import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import http from 'node:http';
import { executeTool } from '../tools/registry.js';
import { validateCleanNickname, computeLeague } from '../tools/quizTools.js';
import { isSupabaseConfigured } from '../config/env.js';
import app from '../server.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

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
  console.log('--- SwasthSaathi Step 6 Verification ---');

  // 1. Verify 100+ seeded curated quiz questions across 7 categories
  const seed = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../data/quiz_questions.json'), 'utf8')
  );
  assert.ok(seed.length >= 100, `Expected >=100 quiz questions, got ${seed.length}`);
  const cats = new Set(seed.map((q) => q.category));
  assert.equal(cats.size, 7);
  console.log(`✅ Verified ${seed.length} curated quiz questions across ${cats.size} categories`);

  // 2. Verify Nickname Profanity Filter & League Tiers
  assert.equal(validateCleanNickname('Asha_Learner').valid, true);
  assert.equal(validateCleanNickname('stupid_user').valid, false);
  assert.equal(computeLeague(50), 'Bronze');
  assert.equal(computeLeague(350), 'Silver');
  assert.equal(computeLeague(1200), 'Gold');
  console.log('✅ Nickname profanity filter & Bronze/Silver/Gold league tiers verified');

  // 3. Verify getQuizQuestions & submitQuizAnswer (server-side XP)
  const daily = await executeTool('getQuizQuestions', { dailyChallenge: true });
  assert.equal(daily.questions.length, 5);
  assert.equal(daily.questions[0].correct_index, undefined); // Never leak answer before submission!

  const firstQ = seed.find((q) => q.id === daily.questions[0].id);
  const submit = await executeTool('submitQuizAnswer', {
    questionId: firstQ.id,
    selectedIndex: firstQ.correct_index,
    isDailyChallenge: true,
  });
  assert.equal(submit.isCorrect, true);
  assert.ok(submit.xpEarned > 0);
  assert.ok(submit.stats.xp >= submit.xpEarned);
  console.log(`✅ Server-side quiz grading & XP computation verified (+${submit.xpEarned} XP)`);

  // 4. Verify Express /api/quiz/leaderboard & opt-in privacy
  if (!isSupabaseConfigured()) {
    const badOptIn = await invokeExpress(app, 'PATCH', '/api/quiz/leaderboard-opt-in', {
      optIn: true,
      nickname: 'badword_idiot',
    });
    assert.equal(badOptIn.status, 400);

    const goodOptIn = await invokeExpress(app, 'PATCH', '/api/quiz/leaderboard-opt-in', {
      optIn: true,
      nickname: 'HealthChamp01',
      companionId: 'sprout-plant',
    });
    assert.equal(goodOptIn.status, 200);

    const board = await invokeExpress(app, 'GET', '/api/quiz/leaderboard?scope=all_time');
    assert.equal(board.status, 200);
    assert.ok(board.body.entries.some((e) => e.nickname === 'HealthChamp01'));
    // Ensure NO email, user_id, or health data is exposed
    for (const row of board.body.entries) {
      assert.deepEqual(Object.keys(row).sort(), ['companion_id', 'league', 'nickname', 'xp']);
    }
    console.log('✅ Leaderboard opt-in, profanity block, and privacy-safe fields verified');
  }

  console.log('🎉 All Step 6 checks passed!');
}

runVerification().catch((err) => {
  console.error('❌ Step 6 verification failed:', err);
  process.exit(1);
});
