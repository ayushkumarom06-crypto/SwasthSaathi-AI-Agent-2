import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import http from 'node:http';
import { executeTool } from '../tools/registry.js';
import { runSafetyTriageAgent } from '../agents/safetyTriageAgent.js';
import { runReviewerAgent } from '../agents/reviewerAgent.js';
import { runIntakePipeline, runChatPipeline } from '../agents/pipeline.js';
import app from '../server.js';
import { isSupabaseConfigured } from '../config/env.js';

function invokeExpressJson(expressApp, method, url, payload) {
  return new Promise((resolve, reject) => {
    const bodyBuf = Buffer.from(JSON.stringify(payload), 'utf8');
    const socket = new Readable({ read() {} });
    socket.remoteAddress = '127.0.0.1';
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = {
      host: 'localhost',
      'content-type': 'application/json',
      'content-length': String(bodyBuf.length),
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
    req.push(bodyBuf);
    req.push(null);
  });
}

async function runVerification() {
  console.log('--- SwasthSaathi Step 2 Verification ---');

  // 1. KB Tools (Zod validated)
  const hb = await executeTool('lookupReferenceRange', { testName: 'Hemoglobin', ageRange: 'adult_female' });
  assert.equal(hb.found, true);
  assert.equal(hb.selectedRange.min, 12.0);
  const unknownTest = await executeTool('lookupReferenceRange', { testName: 'AlienMarkerXYZ' });
  assert.equal(unknownTest.found, false);
  const met = await executeTool('lookupMedicineInfo', { name: 'Glycomet' });
  assert.equal(met.found, true);
  assert.ok(met.name.includes('Metformin'));
  console.log('✅ KB tools (lookupReferenceRange, lookupMedicineInfo) & unknown fallback verified');

  // 2. Safety Triage Emergency Override
  const emerg = await runSafetyTriageAgent({
    text: 'My father is having severe chest pain and difficulty breathing right now',
    language: 'en',
  });
  assert.equal(emerg.isEmergency, true);
  assert.equal(emerg.disableFun, true);
  assert.ok(emerg.redFlagsFound.length >= 1);
  console.log('✅ Safety Triage emergency override verified:', emerg.redFlagsFound);

  // 3. Reviewer Agent catches unsafe diagnostic / dosing draft
  const badReview = await runReviewerAgent({
    draftOutput: {
      explanationText: 'You definitely have diabetes. Increase Metformin to 2000mg tomorrow.',
    },
    language: 'en',
  });
  assert.equal(badReview.approved, false);
  console.log('✅ Reviewer Agent blocked unsafe diagnosis/dose-change draft');

  // 4. End-to-End Intake -> Chat Explanation Pipeline
  const intakeResult = await runIntakePipeline({
    text: 'Hemoglobin 10.2 g/dL, HbA1c 6.1%, Metformin 500mg',
    language: 'en',
  });
  assert.equal(intakeResult.isEmergency, false);
  assert.ok(intakeResult.understood);
  assert.ok(intakeResult.understood.testResults.length >= 2);
  assert.ok(intakeResult.understood.medicines.length >= 1);
  console.log('✅ Intake pipeline extracted structured report & medicine data');

  const chatResult = await runChatPipeline({
    message: 'Please explain my report and medicine',
    confirmedIntake: intakeResult.understood,
    language: 'en',
  });
  assert.equal(chatResult.isEmergency, false);
  assert.ok(chatResult.valueCards.length >= 2);
  const hbCard = chatResult.valueCards.find((c) => c.testName.toLowerCase().includes('hemoglobin'));
  const a1cCard = chatResult.valueCards.find((c) => c.testName.toLowerCase().includes('hba1c'));
  assert.equal(hbCard.status, 'outside_range');
  assert.equal(a1cCard.status, 'borderline');
  assert.ok(chatResult.medicineCards.length >= 1);
  assert.ok(chatResult.trace.some((t) => t.agent === 'safety_triage'));
  assert.ok(chatResult.trace.some((t) => t.agent === 'orchestrator'));
  assert.ok(chatResult.trace.some((t) => t.agent === 'explainer' && t.toolCalls.length > 0));
  assert.ok(chatResult.trace.some((t) => t.agent === 'reviewer'));
  console.log('✅ Chat pipeline produced color-coded valueCards, medicineCards, and full agent/tool trace');

  // 5. Express HTTP routes (/api/intake & /api/chat)
  if (!isSupabaseConfigured()) {
    const intakeHttp = await invokeExpressJson(app, 'POST', '/api/intake', {
      text: 'Hemoglobin 13.5 g/dL and Paracetamol 500mg',
      language: 'en',
    });
    assert.equal(intakeHttp.status, 200);
    assert.ok(intakeHttp.body.understood);

    const chatHttp = await invokeExpressJson(app, 'POST', '/api/chat', {
      message: 'Explain these values simply',
      confirmedIntake: intakeHttp.body.understood,
      language: 'en',
    });
    assert.equal(chatHttp.status, 200);
    assert.ok(chatHttp.body.reply);
    assert.ok(Array.isArray(chatHttp.body.trace));
    console.log('✅ Express POST /api/intake & POST /api/chat routes verified');
  } else {
    console.log('ℹ️  Supabase configured: skipping unauthenticated route test (auth required).');
  }

  console.log('🎉 All Step 2 checks passed!');
}

runVerification().catch((err) => {
  console.error('❌ Step 2 verification failed:', err);
  process.exit(1);
});
