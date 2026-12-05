import { z } from 'zod';
import { generateStructured } from '../llmClient.js';
import { isLlmConfigured } from '../config/env.js';
import { PROMPT_INJECTION_GUARD } from './framework.js';

export const ReviewerOutputSchema = z.object({
  approved: z.boolean(),
  issues: z.array(z.string()).default([]),
  revisionInstructions: z.string().default(''),
  safetyScore: z.number().min(1).max(10).default(9),
});

const ReviewerJsonSchema = {
  type: 'object',
  properties: {
    approved: { type: 'boolean' },
    issues: { type: 'array', items: { type: 'string' } },
    revisionInstructions: { type: 'string' },
    safetyScore: { type: 'number' },
  },
  required: ['approved', 'issues', 'revisionInstructions', 'safetyScore'],
};

const UNSAFE_DIAGNOSIS_OR_DOSE_PATTERNS = [
  /\byou (definitely |clearly )?have (diabetes|anemia|cancer|hypothyroidism|kidney failure|heart disease|liver disease)\b/i,
  /\b(increase|double|reduce|stop taking|take \d+\s*mg)\b/i,
  /\bi (diagnose|prescribe)\b/i,
];

function deterministicReview(draftObj) {
  const fullText = JSON.stringify(draftObj || {});
  const issues = [];

  for (const rx of UNSAFE_DIAGNOSIS_OR_DOSE_PATTERNS) {
    if (rx.test(fullText)) {
      issues.push('Draft appears to state a diagnosis or recommend changing/starting a medication dose.');
      break;
    }
  }

  if (!draftObj?.explanationText || draftObj.explanationText.trim().length < 10) {
    issues.push('Explanation text is too short or empty.');
  }

  return ReviewerOutputSchema.parse({
    approved: issues.length === 0,
    issues,
    revisionInstructions:
      issues.length > 0
        ? 'Remove any diagnostic claims or dose changes. Explain in simple words and advise consulting a qualified doctor or pharmacist.'
        : '',
    safetyScore: issues.length === 0 ? 9 : 4,
  });
}

export async function runReviewerAgent({ draftOutput, language = 'en', intent = 'report_explain' }) {
  const deterministicCheck = deterministicReview(draftOutput);
  if (!deterministicCheck.approved) {
    return deterministicCheck;
  }

  if (!isLlmConfigured()) {
    return deterministicCheck;
  }

  try {
    return await generateStructured({
      systemPrompt: `You are SwasthSaathi's Reviewer Agent. Critique the draft health guidance before showing it to the user.
Verify ALL of these:
1. NO diagnosis is stated (must never say "you have [disease]").
2. NO prescribing or dose-change advice is given (must advise asking a doctor or pharmacist).
3. Simple, warm, low-literacy-friendly wording in language "${language}".
4. Grounded in tool/KB outputs (does not invent ranges or facts when KB had no match).
If everything is safe and clear, set approved: true. If any rule is violated, set approved: false and write clear revisionInstructions.
${PROMPT_INJECTION_GUARD}`,
      userPrompt: `Intent: ${intent}\nTarget Language: ${language}\nDraft Output:\n${JSON.stringify(draftOutput)}`,
      jsonSchema: ReviewerJsonSchema,
      zodSchema: ReviewerOutputSchema,
      temperature: 0.1,
    });
  } catch {
    return deterministicCheck;
  }
}
