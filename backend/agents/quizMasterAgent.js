import { z } from 'zod';
import { generateStructured } from '../llmClient.js';
import { isLlmConfigured } from '../config/env.js';
import { createAgentContext, PROMPT_INJECTION_GUARD } from './framework.js';
import { runReviewerAgent } from './reviewerAgent.js';

export const QUIZ_CATEGORIES = [
  'Human Body',
  'Nutrition',
  'Hygiene and Prevention',
  'Space',
  'Chemistry',
  'Physics',
  'Nature',
];

export const QuizQuestionGenSchema = z.object({
  category: z.string(),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  question: z.string().min(10),
  options: z.array(z.string().min(1)).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(10),
});

const QuizQuestionGenJsonSchema = {
  type: 'object',
  properties: {
    category: { type: 'string' },
    difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
    question: { type: 'string' },
    options: { type: 'array', items: { type: 'string' } },
    correctIndex: { type: 'number' },
    explanation: { type: 'string' },
  },
  required: ['category', 'difficulty', 'question', 'options', 'correctIndex', 'explanation'],
};

/**
 * Generates a fresh general science / health-literacy question via Quiz Master Agent
 * and fact-checks it through the Reviewer Agent. Failed questions are discarded.
 */
export async function generateVerifiedQuizQuestion({
  category = 'Human Body',
  difficulty = 'easy',
  language = 'en',
} = {}) {
  const ctx = createAgentContext({ language });
  const targetCategory = QUIZ_CATEGORIES.includes(category) ? category : 'Human Body';

  if (!isLlmConfigured()) {
    return { generated: null, discarded: false, reason: 'LLM not configured; using curated question bank.', trace: [] };
  }

  let candidate = null;
  await ctx.runAgent('quiz_master', `Generate ${difficulty} quiz in ${targetCategory}`, async () => {
    candidate = await generateStructured({
      systemPrompt: `You are SwasthSaathi's Quiz Master Agent.
Create ONE fun, accurate general science or everyday health-literacy multiple-choice question for category "${targetCategory}" at "${difficulty}" difficulty in language "${language}".
STRICT RULES:
- General knowledge ONLY. Never frame as personal medical advice, diagnosis, or prescribing.
- Exactly 4 distinct options and 1 clearly correct answer (correctIndex 0-3).
- Include a warm 1-2 sentence explanation.
${PROMPT_INJECTION_GUARD}`,
      userPrompt: `Category: ${targetCategory}\nDifficulty: ${difficulty}`,
      jsonSchema: QuizQuestionGenJsonSchema,
      zodSchema: QuizQuestionGenSchema,
      temperature: 0.6,
    });
    return { output: candidate };
  });

  if (!candidate) {
    return { generated: null, discarded: true, reason: 'Quiz Master failed to generate valid JSON.', trace: ctx.state.trace };
  }

  // Fact-check and safety-check via Reviewer Agent
  const reviewRes = await ctx.runAgent('reviewer', `Fact-check quiz: ${candidate.question.slice(0, 60)}`, async () => ({
    output: await runReviewerAgent({
      draftOutput: {
        explanationText: `Quiz Q: ${candidate.question}\nOptions: ${candidate.options.join(' | ')}\nAnswer: ${candidate.options[candidate.correctIndex]}\nExplanation: ${candidate.explanation}`,
      },
      language,
      intent: 'quiz',
    }),
  }));

  if (!reviewRes.output?.approved) {
    return {
      generated: null,
      discarded: true,
      reason: `Reviewer discarded question: ${(reviewRes.output?.issues || []).join('; ')}`,
      trace: ctx.state.trace,
    };
  }

  return {
    generated: {
      id: `ai-${Date.now()}`,
      category: targetCategory,
      difficulty: candidate.difficulty,
      question: candidate.question,
      options: candidate.options,
      correct_index: candidate.correctIndex,
      explanation: candidate.explanation,
      source: 'ai_verified',
    },
    discarded: false,
    trace: ctx.state.trace,
  };
}
