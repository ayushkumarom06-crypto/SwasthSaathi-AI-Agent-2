import { z } from 'zod';
import { generateWithTools, generateStructured } from '../llmClient.js';
import { isLlmConfigured } from '../config/env.js';
import { executeTool, getToolDeclarations } from '../tools/registry.js';
import { PROMPT_INJECTION_GUARD, wrapUntrustedData } from './framework.js';

export const CareNavigatorOutputSchema = z.object({
  explanationText: z.string(),
  recommendedDoctorOrFacility: z.string().default('Primary Health Centre (PHC) or General Physician'),
  nearbyCareChecklist: z.array(z.string()).default([]),
  schemes: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        category: z.string().default(''),
        eligibilitySummary: z.string(),
        benefits: z.string(),
        requiredDocuments: z.array(z.string()).default([]),
        officialUrl: z.string().default(''),
        verificationNote: z.string(),
        citation: z.string(),
      })
    )
    .default([]),
  firstAidGuide: z
    .object({
      topic: z.string(),
      summary: z.string().default(''),
      steps: z.array(z.string()).default([]),
      doNotDo: z.array(z.string()).default([]),
      callEmergencyTriggers: z.array(z.string()).default([]),
      emergencyNumberNote: z.string().default(''),
      citation: z.string().default(''),
    })
    .nullable()
    .default(null),
  questionsForDoctor: z.array(z.string()).default([]),
  kbCitations: z.array(z.string()).default([]),
});

const CareNavigatorJsonSchema = {
  type: 'object',
  properties: {
    explanationText: { type: 'string' },
    recommendedDoctorOrFacility: { type: 'string' },
    nearbyCareChecklist: { type: 'array', items: { type: 'string' } },
    schemes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          category: { type: 'string' },
          eligibilitySummary: { type: 'string' },
          benefits: { type: 'string' },
          requiredDocuments: { type: 'array', items: { type: 'string' } },
          officialUrl: { type: 'string' },
          verificationNote: { type: 'string' },
          citation: { type: 'string' },
        },
        required: ['id', 'name', 'eligibilitySummary', 'benefits', 'verificationNote', 'citation'],
      },
    },
    firstAidGuide: {
      type: 'object',
      properties: {
        topic: { type: 'string' },
        summary: { type: 'string' },
        steps: { type: 'array', items: { type: 'string' } },
        doNotDo: { type: 'array', items: { type: 'string' } },
        callEmergencyTriggers: { type: 'array', items: { type: 'string' } },
        emergencyNumberNote: { type: 'string' },
        citation: { type: 'string' },
      },
    },
    questionsForDoctor: { type: 'array', items: { type: 'string' } },
    kbCitations: { type: 'array', items: { type: 'string' } },
  },
  required: ['explanationText', 'recommendedDoctorOrFacility', 'nearbyCareChecklist', 'schemes', 'questionsForDoctor', 'kbCitations'],
};

function inferDoctorType(text = '') {
  const lower = text.toLowerCase();
  if (/\b(pregnan|maternal|period|gynec|delivery)\b/.test(lower)) {
    return 'Obstetrician / Gynecologist (or Maternal Clinic at PHC/CHC)';
  }
  if (/\b(child|baby|infant|pediatric|vaccine)\b/.test(lower)) {
    return 'Pediatrician (or RBSK / Immunization Clinic at PHC/CHC)';
  }
  if (/\b(kidney|creatinine|dialysis|urine)\b/.test(lower)) {
    return 'General Physician or Nephrologist (District Hospital / PMNDP center)';
  }
  if (/\b(sugar|diabetes|thyroid|tsh|hba1c|bp|pressure|heart)\b/.test(lower)) {
    return 'General Physician / Internal Medicine (Ayushman Arogya Mandir or CHC)';
  }
  if (/\b(stress|sad|anxiety|sleep|mental)\b/.test(lower)) {
    return 'Primary Doctor or Counselor (call free Tele-MANAS 14416)';
  }
  return 'General Physician at your nearest Primary Health Centre (PHC) or Community Health Centre (CHC)';
}

async function runDeterministicCareNavigator({ message, intent, language, profile }) {
  const toolCalls = [];
  const citations = new Set();
  let schemes = [];
  let firstAidGuide = null;

  if (intent === 'first_aid') {
    const started = Date.now();
    const fa = await executeTool('getFirstAid', { topic: message });
    toolCalls.push({
      tool_name: 'getFirstAid',
      input: { topic: message },
      output: fa,
      status: 'completed',
      duration_ms: Date.now() - started,
    });
    citations.add(fa.citation);
    if (fa.found) {
      firstAidGuide = {
        topic: fa.topic,
        summary: fa.summary || '',
        steps: fa.steps,
        doNotDo: fa.doNotDo,
        callEmergencyTriggers: fa.callEmergencyTriggers,
        emergencyNumberNote: fa.emergencyNumberNote,
        citation: fa.citation,
      };
    }
  } else {
    const started = Date.now();
    const ageRange = profile?.age_range || 'adult';
    const region = profile?.region || '';
    const schemeRes = await executeTool('searchHealthSchemes', {
      need: message,
      ageRange,
      region,
    });
    toolCalls.push({
      tool_name: 'searchHealthSchemes',
      input: { need: message, ageRange, region },
      output: schemeRes,
      status: 'completed',
      duration_ms: Date.now() - started,
    });
    schemes = schemeRes.schemes || [];
    for (const s of schemes) citations.add(s.citation);
  }

  const facility = inferDoctorType(message);
  const isHindi = String(language).toLowerCase().startsWith('hi');
  const explanationText =
    intent === 'first_aid' && firstAidGuide
      ? `${firstAidGuide.topic}: ${firstAidGuide.summary} ${firstAidGuide.emergencyNumberNote}`
      : isHindi
      ? `आपके लक्षणों/आवश्यकता के आधार पर सुझावित डॉक्टर या केंद्र: ${facility}। नीचे संबंधित सरकारी स्वास्थ्य योजनाएं और जरूरी दस्तावेज दिए गए हैं (कृपया आधिकारिक वेबसाइट पर पुष्टि करें)।`
      : `Based on what you shared, a helpful starting point is: ${facility}. Below is a checklist of what to carry and matching public health schemes (always verify eligibility on the official website).`;

  return {
    output: CareNavigatorOutputSchema.parse({
      explanationText,
      recommendedDoctorOrFacility: facility,
      nearbyCareChecklist: [
        'Carry your Aadhaar / Government Photo ID and Ration or Health Card (if available)',
        'Bring previous lab reports, OPD slips, and current medicine strips',
        'Write down your main symptoms and when they started',
      ],
      schemes,
      firstAidGuide,
      questionsForDoctor: [
        'Is this condition manageable at a PHC/CHC or do I need a District Hospital specialist?',
        'Are these lab tests or medicines covered free at the government pharmacy / Jan Aushadhi Kendra?',
      ],
      kbCitations: Array.from(citations),
    }),
    toolCalls,
  };
}

export async function runCareNavigatorAgent({
  message,
  intent = 'care_navigation',
  language = 'en',
  profile = null,
  revisionFeedback = null,
}) {
  if (!isLlmConfigured()) {
    return runDeterministicCareNavigator({ message, intent, language, profile });
  }

  const tools = getToolDeclarations(['searchHealthSchemes', 'getFirstAid']);
  const systemPrompt = `You are SwasthSaathi's Care Navigator Agent.
Help users understand WHICH type of doctor or public facility (PHC, CHC, District Hospital, specialist) to visit, what documents/items to bring, and which public health schemes or first-aid steps apply — using ONLY the curated knowledge base tools.

STRICT RULES:
1. Call searchHealthSchemes for care/scheme questions and getFirstAid for first-aid questions using function calling.
2. NEVER invent scheme names, cash amounts, or eligibility rules not returned by searchHealthSchemes. Always include "Verify on the official website" for schemes.
3. NEVER diagnose diseases or prescribe medicines.
4. Reply in simple, accessible language "${language}".
5. Return strict JSON matching CareNavigatorOutputSchema.
${PROMPT_INJECTION_GUARD}`;

  const promptParts = [
    `Intent: ${intent}`,
    `Language: ${language}`,
    profile ? `User Profile Hint: ageRange=${profile.age_range || 'adult'}, region=${profile.region || ''}` : '',
    wrapUntrustedData('USER_MESSAGE', message || ''),
    revisionFeedback ? `REVIEWER REVISION FEEDBACK: ${revisionFeedback}` : '',
  ].filter(Boolean);

  try {
    const { text, toolCallsExecuted } = await generateWithTools({
      systemPrompt,
      userPrompt: promptParts.join('\n\n'),
      tools,
      toolExecutor: executeTool,
      maxToolRounds: 4,
      temperature: 0.2,
    });

    let parsed = null;
    try {
      const clean = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
      const check = CareNavigatorOutputSchema.safeParse(JSON.parse(clean));
      if (check.success) parsed = check.data;
    } catch {
      // Repair below
    }

    if (!parsed) {
      parsed = await generateStructured({
        systemPrompt: `Convert the Care Navigator draft into strict JSON matching the schema in language "${language}". Preserve all schemes, citations, and first-aid triggers.`,
        userPrompt: `Draft:\n${text}\n\nTool Results:\n${JSON.stringify(toolCallsExecuted)}`,
        jsonSchema: CareNavigatorJsonSchema,
        zodSchema: CareNavigatorOutputSchema,
        temperature: 0.1,
      });
    }

    return { output: parsed, toolCalls: toolCallsExecuted };
  } catch {
    return runDeterministicCareNavigator({ message, intent, language, profile });
  }
}
