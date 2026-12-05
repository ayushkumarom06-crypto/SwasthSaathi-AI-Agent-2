import { z } from 'zod';
import { generateStructured } from '../llmClient.js';
import { isLlmConfigured } from '../config/env.js';
import { PROMPT_INJECTION_GUARD, wrapUntrustedData } from './framework.js';

export const IntentEnum = z.enum([
  'report_explain',
  'prescription_explain',
  'care_navigation',
  'medication',
  'first_aid',
  'wellbeing',
  'quiz',
  'casual',
  'emergency',
]);

export const OrchestratorOutputSchema = z.object({
  intent: IntentEnum,
  detectedLanguage: z.string().min(2).default('en'),
  involvesPainOrDistress: z.boolean(),
  routeToAgents: z.array(z.string()).min(1),
  reasoning: z.string(),
});

const OrchestratorJsonSchema = {
  type: 'object',
  properties: {
    intent: {
      type: 'string',
      enum: [
        'report_explain',
        'prescription_explain',
        'care_navigation',
        'medication',
        'first_aid',
        'wellbeing',
        'quiz',
        'casual',
        'emergency',
      ],
    },
    detectedLanguage: { type: 'string' },
    involvesPainOrDistress: { type: 'boolean' },
    routeToAgents: { type: 'array', items: { type: 'string' } },
    reasoning: { type: 'string' },
  },
  required: ['intent', 'detectedLanguage', 'involvesPainOrDistress', 'routeToAgents', 'reasoning'],
};

function detectLanguageHeuristic(text, fallbackLang = 'en') {
  if (/[\u0900-\u097F]/.test(text)) return 'hi'; // Devanagari (Hindi/Marathi)
  if (/[\u0980-\u09FF]/.test(text)) return 'bn'; // Bengali
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta'; // Tamil
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te'; // Telugu
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu'; // Gujarati
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn'; // Kannada
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml'; // Malayalam
  if (/[\u0A00-\u0A7F]/.test(text)) return 'pa'; // Punjabi
  return fallbackLang || 'en';
}

function classifyDeterministic(text, confirmedIntake, preferredLanguage) {
  const lower = String(text || '').toLowerCase();
  const lang = confirmedIntake?.language || detectLanguageHeuristic(text, preferredLanguage);

  if (confirmedIntake?.documentType === 'lab_report' || (confirmedIntake?.testResults?.length || 0) > 0) {
    return {
      intent: 'report_explain',
      detectedLanguage: lang,
      involvesPainOrDistress: true,
      routeToAgents: ['explainer', 'reviewer'],
      reasoning: 'Confirmed intake contains lab report test values.',
    };
  }
  if (confirmedIntake?.documentType === 'prescription' || (confirmedIntake?.medicines?.length || 0) > 0) {
    return {
      intent: 'prescription_explain',
      detectedLanguage: lang,
      involvesPainOrDistress: true,
      routeToAgents: ['explainer', 'reviewer'],
      reasoning: 'Confirmed intake contains prescription medicines.',
    };
  }
  if (/\b(burn|cut|choking|faint|snake|heatstroke|first aid|first-aid)\b|जलने|चोट/i.test(lower)) {
    return {
      intent: 'first_aid',
      detectedLanguage: lang,
      involvesPainOrDistress: true,
      routeToAgents: ['care_navigator', 'reviewer'],
      reasoning: 'User requested first-aid guidance.',
    };
  }
  if (/\b(scheme|ayushman|insurance|which doctor|hospital|clinic|specialist|facility)\b|योजना|कौन से डॉक्टर/i.test(lower)) {
    return {
      intent: 'care_navigation',
      detectedLanguage: lang,
      involvesPainOrDistress: true,
      routeToAgents: ['care_navigator', 'reviewer'],
      reasoning: 'User asked about doctor/facility type or health schemes.',
    };
  }
  if (/\b(stressed|anxious|lonely|sad|overwhelmed|sleep|worried|depressed|mental)\b|तनाव|चिंता|उदास/i.test(lower)) {
    return {
      intent: 'wellbeing',
      detectedLanguage: lang,
      involvesPainOrDistress: true,
      routeToAgents: ['explainer', 'reviewer'],
      reasoning: 'User expressed emotional wellbeing concern.',
    };
  }
  if (/\b(report|hemoglobin|hba1c|sugar|cholesterol|tsh|creatinine|lab|cbc|test)\b|रिपोर्ट|हीमोग्लोबिन|जांच/i.test(lower)) {
    return {
      intent: 'report_explain',
      detectedLanguage: lang,
      involvesPainOrDistress: true,
      routeToAgents: ['explainer', 'reviewer'],
      reasoning: 'User asked to explain lab test or medical report.',
    };
  }
  if (/\b(prescription|medicine|tablet|syrup|capsule|pill|dolo|metformin|paracetamol|amlodipine)\b|दवाई|दवा|पर्चा|गोली/i.test(lower)) {
    return {
      intent: 'prescription_explain',
      detectedLanguage: lang,
      involvesPainOrDistress: true,
      routeToAgents: ['explainer', 'reviewer'],
      reasoning: 'User asked about medicines or a prescription.',
    };
  }
  if (/\b(reminder|schedule|track|missed dose)\b/i.test(lower)) {
    return {
      intent: 'medication',
      detectedLanguage: lang,
      involvesPainOrDistress: true,
      routeToAgents: ['explainer', 'reviewer'],
      reasoning: 'User asked about medication schedule or reminders.',
    };
  }
  if (/\b(quiz|brain boost|trivia)\b/i.test(lower)) {
    return {
      intent: 'quiz',
      detectedLanguage: lang,
      involvesPainOrDistress: false,
      routeToAgents: ['quiz_master'],
      reasoning: 'User asked about Brain Boost quiz.',
    };
  }

  return {
    intent: 'casual',
    detectedLanguage: lang,
    involvesPainOrDistress: false,
    routeToAgents: ['explainer', 'reviewer'],
    reasoning: 'General health or casual question.',
  };
}

export async function runOrchestratorAgent({
  text,
  confirmedIntake = null,
  preferredLanguage = 'en',
}) {
  if (!isLlmConfigured()) {
    return OrchestratorOutputSchema.parse(
      classifyDeterministic(text, confirmedIntake, preferredLanguage)
    );
  }

  try {
    const contextSummary = confirmedIntake
      ? `User message: ${text}\nConfirmed Intake Summary: ${JSON.stringify(confirmedIntake)}`
      : `User message: ${text}`;

    const result = await generateStructured({
      systemPrompt: `You are SwasthSaathi's Orchestrator Agent.
Classify the user's request into exactly one intent:
- report_explain (explaining lab tests, blood/urine reports, vitals)
- prescription_explain (explaining medicines, prescriptions, medicine strips)
- care_navigation (which doctor/facility to visit, public health schemes, insurance documents)
- medication (medicine tracker, reminders, adherence)
- first_aid (burns, cuts, choking, fever, heatstroke, etc.)
- wellbeing (stress, worry, sadness, sleep, mental wellbeing)
- quiz (science/health trivia)
- casual (greeting, fun fact, joke, general curiosity)
- emergency (life-threatening symptoms)

Also auto-detect the user's language code (e.g. "en", "hi", "bn", "ta", "te", "mr", "gu", "kn", "ml", "pa", or user's preferred "${preferredLanguage}" if unclear), set involvesPainOrDistress=true whenever pain, illness, worry, stress, or medical concern is mentioned, and list routeToAgents.
${PROMPT_INJECTION_GUARD}`,
      userPrompt: wrapUntrustedData('USER_DATA', contextSummary),
      jsonSchema: OrchestratorJsonSchema,
      zodSchema: OrchestratorOutputSchema,
      temperature: 0.1,
    });

    return result;
  } catch {
    return OrchestratorOutputSchema.parse(
      classifyDeterministic(text, confirmedIntake, preferredLanguage)
    );
  }
}
