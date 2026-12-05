import assert from 'node:assert/strict';
import { executeTool } from '../tools/registry.js';
import { runCompanionAgent } from '../agents/companionAgent.js';
import { runChatPipeline } from '../agents/pipeline.js';

async function runVerification() {
  console.log('--- SwasthSaathi Step 5 Verification ---');

  // 1. Curated Fun Facts & Jokes tools
  const fact = await executeTool('getFunFact', { category: 'Nutrition' });
  assert.ok(fact.fact.length > 10);
  const joke = await executeTool('getJoke', {});
  assert.ok(joke.setup && joke.punchline);
  console.log('✅ getFunFact & getJoke tools verified');

  // 2. Companion Agent enforces serious mode & blocks jokes on pain/illness/emergency
  const seriousPain = await runCompanionAgent({
    message: 'Tell me a joke, I have terrible stomach pain',
    intent: 'report_explain',
    disableFun: true,
  });
  assert.equal(seriousPain.output.tone, 'serious');
  assert.equal(seriousPain.output.includedJoke, false);
  console.log('✅ Companion Agent enforced serious mode & no jokes during pain/medical intent');

  // 3. Companion Agent allows joke ONLY when asked on casual topic
  const casualJoke = await runCompanionAgent({
    message: 'Tell me a science joke!',
    intent: 'casual',
    disableFun: false,
  });
  assert.equal(casualJoke.output.tone, 'fun');
  assert.equal(casualJoke.output.includedJoke, true);
  console.log('✅ Companion Agent playful joke on casual request verified');

  // 4. End-to-end chat pipeline includes Companion output & respects emergency serious mode
  const emergChat = await runChatPipeline({
    message: 'Severe chest pain, tell me a joke',
    language: 'en',
  });
  assert.equal(emergChat.isEmergency, true);
  assert.equal(emergChat.disableFun, true);
  assert.equal(emergChat.companion.tone, 'serious');
  assert.equal(emergChat.companion.includedJoke, false);
  console.log('✅ Emergency chat pipeline locked Companion to serious/concerned mode');

  console.log('🎉 All Step 5 checks passed!');
}

runVerification().catch((err) => {
  console.error('❌ Step 5 verification failed:', err);
  process.exit(1);
});
