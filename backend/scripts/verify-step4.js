import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import http from 'node:http';
import { executeTool } from '../tools/registry.js';
import { runChatPipeline } from '../agents/pipeline.js';
import { isSupabaseConfigured } from '../config/env.js';
import app from '../server.js';

function invokeExpress(expressApp, method, url, payload = null) {
  return new Promise((resolve, reject) => {
    const bodyBuf = payload ? Buffer.from(JSON.stringify(payload), 'utf8') : null;
    const socket = new Readable({ read() {} });
    socket.remoteAddress = '127.0.0.1';
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = {
      host: 'localhost',
      ...(bodyBuf ? { 'content-type': 'application/json', 'content-length': String(bodyBuf.length) } : {}),
    };

    const res = new http.ServerResponse(req);
    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      return origWrite(chunk, encoding, cb);
    };
    res.end = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      const str = Buffer.concat(chunks).toString('utf8');
      resolve({ status: res.statusCode, body: str ? JSON.parse(str) : null });
      return origEnd(chunk, encoding, cb);
    };

    expressApp(req, res, (err) => {
      if (err) reject(err);
    });
    if (bodyBuf) req.push(bodyBuf);
    req.push(null);
  });
}

async function runVerification() {
  console.log('--- SwasthSaathi Step 4 Verification ---');

  // 1. Verify searchHealthSchemes & getFirstAid tools
  const schemesRes = await executeTool('searchHealthSchemes', {
    need: 'pregnancy delivery',
    ageRange: 'adult',
    region: 'Bihar',
  });
  assert.ok(schemesRes.count >= 1);
  assert.ok(schemesRes.schemes[0].verificationNote.toLowerCase().includes('verify'));
  console.log(`✅ searchHealthSchemes tool returned ${schemesRes.count} schemes with verification notes`);

  const burnAid = await executeTool('getFirstAid', { topic: 'burns' });
  assert.equal(burnAid.found, true);
  assert.ok(burnAid.steps.length >= 3);
  assert.ok(burnAid.callEmergencyTriggers.length >= 1);
  console.log('✅ getFirstAid tool verified for burns');

  // 2. Verify Care Navigator routing in pipeline
  const navRes = await runChatPipeline({
    message: 'Which doctor should I see and what health schemes help with dialysis for a senior?',
    language: 'en',
  });
  assert.equal(navRes.intent, 'care_navigation');
  assert.ok(navRes.recommendedDoctorOrFacility);
  assert.ok(navRes.schemes.length >= 1);
  assert.ok(navRes.trace.some((t) => t.agent === 'care_navigator'));
  console.log('✅ Care Navigator pipeline routing & trace verified');

  // 3. Verify First Aid routing in pipeline
  const faRes = await runChatPipeline({
    message: 'First aid for minor burn on hand',
    language: 'en',
  });
  assert.equal(faRes.intent, 'first_aid');
  assert.ok(faRes.firstAidGuide);
  console.log('✅ First-Aid pipeline routing verified');

  // 4. Verify Care, Medications, and My Data HTTP endpoints (in local mode)
  const listSchemesHttp = await invokeExpress(app, 'GET', '/api/care/schemes');
  assert.equal(listSchemesHttp.status, 200);
  assert.ok(listSchemesHttp.body.schemes.length >= 15);
  console.log(`✅ GET /api/care/schemes returned ${listSchemesHttp.body.schemes.length} schemes`);

  const listAidHttp = await invokeExpress(app, 'GET', '/api/care/first-aid');
  assert.equal(listAidHttp.status, 200);
  assert.ok(listAidHttp.body.topics.length >= 10);
  console.log(`✅ GET /api/care/first-aid returned ${listAidHttp.body.topics.length} topics`);

  if (!isSupabaseConfigured()) {
    // Medication CRUD + toggle
    const createMed = await invokeExpress(app, 'POST', '/api/medications', {
      name: 'Metformin',
      dosage: '500mg',
      schedule: ['Morning', 'Night'],
      remindAt: '08:00',
    });
    assert.equal(createMed.status, 201);
    const medId = createMed.body.medication.id;

    const toggleMed = await invokeExpress(app, 'PATCH', `/api/medications/${medId}/toggle`, {
      slot: 'Morning',
      date: '2026-12-01',
      taken: true,
    });
    assert.equal(toggleMed.status, 200);
    assert.equal(toggleMed.body.medication.taken_log.length, 1);

    // Health Notes consent check
    const noConsent = await invokeExpress(app, 'POST', '/api/data/notes', {
      kind: 'general',
      content: 'Ask doctor about HbA1c',
      consentConfirmed: false,
    });
    assert.equal(noConsent.status, 400);

    const withConsent = await invokeExpress(app, 'POST', '/api/data/notes', {
      kind: 'question_for_doctor',
      content: 'Ask doctor about HbA1c',
      consentConfirmed: true,
    });
    assert.equal(withConsent.status, 201);

    // Delete all my data
    const wipeRes = await invokeExpress(app, 'DELETE', '/api/data/all');
    assert.equal(wipeRes.status, 200);
    assert.equal(wipeRes.body.wiped, true);

    const afterWipe = await invokeExpress(app, 'GET', '/api/data');
    assert.equal(afterWipe.body.healthNotes.length, 0);
    console.log('✅ Medications CRUD, explicit-consent health notes, and Delete All My Data verified');
  }

  console.log('🎉 All Step 4 checks passed!');
}

runVerification().catch((err) => {
  console.error('❌ Step 4 verification failed:', err);
  process.exit(1);
});
