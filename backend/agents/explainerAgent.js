import { z } from 'zod';
import { generateWithTools, generateStructured } from '../llmClient.js';
import { isLlmConfigured } from '../config/env.js';
import { executeTool, getToolDeclarations } from '../tools/registry.js';
import { PROMPT_INJECTION_GUARD, wrapUntrustedData } from './framework.js';

export const ValueCardSchema = z.object({
  testName: z.string(),
  observedValue: z.string(),
  unit: z.string().default(''),
  referenceRangeText: z.string().default(''),
  status: z.enum(['in_range', 'borderline', 'outside_range', 'unknown']),
  plainMeaning: z.string(),
  note: z.string(),
  kbCitation: z.string(),
});

export const MedicineCardSchema = z.object({
  name: z.string(),
  printedSchedule: z.string().default(''),
  purpose: z.string(),
  generalPrecautions: z.string(),
  askDoctorOrPharmacist: z.string(),
  kbCitation: z.string(),
});

export const ExplainerOutputSchema = z.object({
  explanationText: z.string(),
  valueCards: z.array(ValueCardSchema).default([]),
  medicineCards: z.array(MedicineCardSchema).default([]),
  questionsForDoctor: z.array(z.string()).default([]),
  kbCitations: z.array(z.string()).default([]),
});

const ExplainerJsonSchema = {
  type: 'object',
  properties: {
    explanationText: { type: 'string' },
    valueCards: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          testName: { type: 'string' },
          observedValue: { type: 'string' },
          unit: { type: 'string' },
          referenceRangeText: { type: 'string' },
          status: { type: 'string', enum: ['in_range', 'borderline', 'outside_range', 'unknown'] },
          plainMeaning: { type: 'string' },
          note: { type: 'string' },
          kbCitation: { type: 'string' },
        },
        required: ['testName', 'observedValue', 'status', 'plainMeaning', 'note', 'kbCitation'],
      },
    },
    medicineCards: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          printedSchedule: { type: 'string' },
          purpose: { type: 'string' },
          generalPrecautions: { type: 'string' },
          askDoctorOrPharmacist: { type: 'string' },
          kbCitation: { type: 'string' },
        },
        required: ['name', 'purpose', 'generalPrecautions', 'askDoctorOrPharmacist', 'kbCitation'],
      },
    },
    questionsForDoctor: { type: 'array', items: { type: 'string' } },
    kbCitations: { type: 'array', items: { type: 'string' } },
  },
  required: ['explanationText', 'valueCards', 'medicineCards', 'questionsForDoctor', 'kbCitations'],
};

function classifyNumericValue(rawVal, range) {
  const num = parseFloat(String(rawVal || '').replace(/[^0-9.-]/g, ''));
  if (Number.isNaN(num) || !range) return 'unknown';

  const { min, max, borderlineLow, borderlineHigh } = range;
  if (num >= min && num <= max) return 'in_range';
  if (
    (typeof borderlineLow === 'number' && num < min && num >= borderlineLow) ||
    (typeof borderlineHigh === 'number' && num > max && num <= borderlineHigh)
  ) {
    return 'borderline';
  }
  return 'outside_range';
}

async function runDeterministicExplainer({ message, confirmedIntake, language }) {
  const toolCalls = [];
  const valueCards = [];
  const medicineCards = [];
  const questions = new Set();
  const citations = new Set();

  const ageRange = confirmedIntake?.patientContext?.ageRange || 'default';

  for (const t of confirmedIntake?.testResults || []) {
    const started = Date.now();
    const res = await executeTool('lookupReferenceRange', { testName: t.testName, ageRange });
    toolCalls.push({
      tool_name: 'lookupReferenceRange',
      input: { testName: t.testName, ageRange },
      output: res,
      status: 'completed',
      duration_ms: Date.now() - started,
    });
    citations.add(res.citation);

    const status = res.found ? classifyNumericValue(t.value, res.selectedRange) : 'unknown';
    const refText = res.selectedRange
      ? `${res.selectedRange.min} – ${res.selectedRange.max} ${res.unit || t.unit || ''}`.trim()
      : t.referencePrinted || 'Check lab report';

    let note = res.message || 'Discuss this value with your doctor.';
    if (res.found) {
      const num = parseFloat(String(t.value || '').replace(/[^0-9.-]/g, ''));
      if (status === 'in_range') {
        note = 'This value is within the standard reference range.';
      } else if (!Number.isNaN(num) && res.selectedRange && num < res.selectedRange.min) {
        note = res.lowNote || 'This value is lower than the typical reference range.';
      } else {
        note = res.highNote || 'This value is higher than the typical reference range.';
      }
      for (const q of res.questionsForDoctor || []) questions.add(q);
    }

    valueCards.push({
      testName: res.found ? res.testName : t.testName,
      observedValue: String(t.value),
      unit: t.unit || res.unit || '',
      referenceRangeText: refText,
      status,
      plainMeaning: res.plainMeaning || 'A lab test from your report.',
      note,
      kbCitation: res.citation,
    });
  }

  for (const m of confirmedIntake?.medicines || []) {
    const started = Date.now();
    const res = await executeTool('lookupMedicineInfo', { name: m.name });
    toolCalls.push({
      tool_name: 'lookupMedicineInfo',
      input: { name: m.name },
      output: res,
      status: 'completed',
      duration_ms: Date.now() - started,
    });
    citations.add(res.citation);

    const scheduleParts = [
      m.dosagePrinted,
      m.frequencyPrinted,
      m.durationPrinted,
      m.instructionsPrinted,
    ].filter(Boolean);

    medicineCards.push({
      name: res.found ? res.name : m.name,
      printedSchedule: scheduleParts.join(' · ') || 'Follow your printed prescription',
      purpose: res.purpose || 'Not found in local medicine guide. Please check with your doctor or pharmacist.',
      generalPrecautions: res.generalPrecautions || 'Follow only the dose and timing written on your prescription.',
      askDoctorOrPharmacist: res.askDoctorOrPharmacist,
      kbCitation: res.citation,
    });
    questions.add('Should I take these medicines before or after food, and are there any interactions?');
  }

  const isHindi = String(language).toLowerCase().startsWith('hi');
  let explanationText = '';
  if (valueCards.length > 0 || medicineCards.length > 0) {
    explanationText = isHindi
      ? 'यहाँ आपकी रिपोर्ट और दवाइयों की सरल जानकारी दी गई है। यह केवल सामान्य जानकारी है — किसी भी बदलाव से पहले अपने डॉक्टर या फार्मासिस्ट से जरूर सलाह लें।'
      : 'Here is a simple explanation based on our health reference guide. Always confirm these details with your doctor or pharmacist before making any changes.';
  } else {
    explanationText = isHindi
      ? 'मैं आपकी मदद के लिए यहाँ हूँ। कृपया अपनी रिपोर्ट के नंबर, दवाई का नाम, या अपना स्वास्थ्य सवाल साझा करें। यह सामान्य जानकारी है, डॉक्टरी सलाह नहीं।'
      : 'I am here to help explain lab reports, prescriptions, and general health questions in simple words. Please share a report, medicine name, or question — and always confirm decisions with a qualified doctor.';
  }

  return {
    output: ExplainerOutputSchema.parse({
      explanationText,
      valueCards,
      medicineCards,
      questionsForDoctor: Array.from(questions),
      kbCitations: Array.from(citations),
    }),
    toolCalls,
  };
}

export async function runExplainerAgent({
  message,
  intent = 'report_explain',
  confirmedIntake = null,
  language = 'en',
  revisionFeedback = null,
}) {
  if (!isLlmConfigured()) {
    return runDeterministicExplainer({ message, confirmedIntake, language });
  }

  const tools = getToolDeclarations(['lookupReferenceRange', 'lookupMedicineInfo']);
  const systemPrompt = `You are SwasthSaathi's Explainer Agent for low-income, rural, and semi-urban families.
Your goal is to explain lab reports, prescriptions, or general health/wellbeing questions in VERY SIMPLE, warm, low-literacy-friendly wording in language "${language}".

STRICT RULES:
1. NEVER diagnose a disease (never say "you have diabetes/anemia/thyroid disease"). Say what the value means in simple terms and suggest asking the doctor.
2. NEVER prescribe medicines or advise changing any dose. Only echo what was printed on the prescription and give general safety precautions from the tool.
3. For EVERY test value or medicine mentioned, you MUST call lookupReferenceRange or lookupMedicineInfo first using function calling. Do NOT guess numbers or facts. If the tool returns found=false, clearly say our guide does not have an entry and recommend checking with a doctor/pharmacist.
4. Cite every KB entry used (e.g. "reference_ranges.json#hb") in kbCitation and kbCitations.
5. For wellbeing questions, be gentle, supportive, make no clinical claims, and encourage talking to a trusted person, doctor, or local helpline (Tele-MANAS 14416 in India).
6. Return your final answer strictly as valid JSON matching:
{
  "explanationText": "...",
  "valueCards": [{ "testName": "...", "observedValue": "...", "unit": "...", "referenceRangeText": "...", "status": "in_range|borderline|outside_range|unknown", "plainMeaning": "...", "note": "...", "kbCitation": "..." }],
  "medicineCards": [{ "name": "...", "printedSchedule": "...", "purpose": "...", "generalPrecautions": "...", "askDoctorOrPharmacist": "...", "kbCitation": "..." }],
  "questionsForDoctor": ["..."],
  "kbCitations": ["..."]
}
${PROMPT_INJECTION_GUARD}`;

  const promptParts = [
    `Intent: ${intent}`,
    `Reply Language: ${language}`,
    wrapUntrustedData('USER_MESSAGE', message || ''),
    confirmedIntake ? wrapUntrustedData('CONFIRMED_INTAKE', JSON.stringify(confirmedIntake)) : '',
    revisionFeedback ? `REVIEWER REVISION FEEDBACK (fix all issues): ${revisionFeedback}` : '',
  ].filter(Boolean);

  try {
    const { text, toolCallsExecuted } = await generateWithTools({
      systemPrompt,
      userPrompt: promptParts.join('\n\n'),
      tools,
      toolExecutor: executeTool,
      maxToolRounds: 5,
      temperature: 0.2,
    });

    // Try parsing final tool-assisted output as JSON; if model answered in prose, repair via generateStructured
    let parsedOutput = null;
    try {
      const stripped = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
      const candidate = JSON.parse(stripped);
      const checked = ExplainerOutputSchema.safeParse(candidate);
      if (checked.success) parsedOutput = checked.data;
    } catch {
      // Repair into strict schema
    }

    if (!parsedOutput) {
      parsedOutput = await generateStructured({
        systemPrompt: `Convert the draft medical explanation into strict JSON matching the schema. Keep language "${language}" and preserve all KB citations and doctor questions. Do not add diagnoses or dose advice.`,
        userPrompt: `Draft:\n${text}\n\nTool Results:\n${JSON.stringify(toolCallsExecuted)}`,
        jsonSchema: ExplainerJsonSchema,
        zodSchema: ExplainerOutputSchema,
        temperature: 0.1,
      });
    }

    return {
      output: parsedOutput,
      toolCalls: toolCallsExecuted,
    };
  } catch (err) {
    // Graceful fallback using deterministic KB lookup if LLM fails or rate-limits
    const fallback = await runDeterministicExplainer({ message, confirmedIntake, language });
    fallback.output.explanationText += ` (Note: AI explanation fell back to curated reference guide due to a temporary service issue: ${err.message})`;
    return fallback;
  }
}
