import { z } from 'zod';
import { generateStructured } from '../llmClient.js';
import { isLlmConfigured } from '../config/env.js';
import { PROMPT_INJECTION_GUARD, wrapUntrustedData } from './framework.js';

export const IntakeTestResultSchema = z.object({
  testName: z.string(),
  value: z.string(),
  unit: z.string().default(''),
  referencePrinted: z.string().default(''),
});

export const IntakeMedicineSchema = z.object({
  name: z.string(),
  dosagePrinted: z.string().default(''),
  frequencyPrinted: z.string().default(''),
  durationPrinted: z.string().default(''),
  instructionsPrinted: z.string().default(''),
});

export const IntakeOutputSchema = z.object({
  language: z.string().default('en'),
  documentType: z.enum(['lab_report', 'prescription', 'medicine_strip', 'voice_or_text', 'other']),
  summary: z.string(),
  testResults: z.array(IntakeTestResultSchema).default([]),
  medicines: z.array(IntakeMedicineSchema).default([]),
  symptoms: z.array(z.string()).default([]),
  patientContext: z
    .object({
      ageRange: z.string().default('adult'),
      relation: z.string().default('self'),
    })
    .default({ ageRange: 'adult', relation: 'self' }),
  needsUserConfirmation: z.boolean().default(true),
  extractionConfidence: z.enum(['high', 'medium', 'low']).default('medium'),
});

const IntakeJsonSchema = {
  type: 'object',
  properties: {
    language: { type: 'string' },
    documentType: {
      type: 'string',
      enum: ['lab_report', 'prescription', 'medicine_strip', 'voice_or_text', 'other'],
    },
    summary: { type: 'string' },
    testResults: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          testName: { type: 'string' },
          value: { type: 'string' },
          unit: { type: 'string' },
          referencePrinted: { type: 'string' },
        },
        required: ['testName', 'value'],
      },
    },
    medicines: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          dosagePrinted: { type: 'string' },
          frequencyPrinted: { type: 'string' },
          durationPrinted: { type: 'string' },
          instructionsPrinted: { type: 'string' },
        },
        required: ['name'],
      },
    },
    symptoms: { type: 'array', items: { type: 'string' } },
    patientContext: {
      type: 'object',
      properties: {
        ageRange: { type: 'string' },
        relation: { type: 'string' },
      },
    },
    needsUserConfirmation: { type: 'boolean' },
    extractionConfidence: { type: 'string', enum: ['high', 'medium', 'low'] },
  },
  required: ['language', 'documentType', 'summary', 'testResults', 'medicines', 'symptoms', 'needsUserConfirmation'],
};

function deterministicIntakeFallback({ text = '', file = null, preferredLanguage = 'en' }) {
  const raw = String(text || '').trim();
  const testResults = [];
  const medicines = [];

  // Lightweight regex extraction for common lab patterns (e.g., "Hemoglobin 10.5 g/dL", "HbA1c: 6.8%")
  const testRegex =
    /\b(hemoglobin|hb|hba1c|fasting blood sugar|fbs|ppbs|tsh|creatinine|cholesterol|ldl|hdl|triglycerides|platelets|wbc|rbc|vitamin d|vitamin b12)\b\s*[:=-]?\s*(\d+(?:\.\d+)?)\s*(g\/dl|mg\/dl|%|u\/l|miu\/l|ng\/ml|pg\/ml|cells\/mcl)?/gi;
  for (const match of raw.matchAll(testRegex)) {
    testResults.push({
      testName: match[1],
      value: match[2],
      unit: match[3] || '',
      referencePrinted: '',
    });
  }

  // Lightweight medicine extraction
  const medRegex =
    /\b(paracetamol|dolo|crocin|metformin|amlodipine|atorvastatin|amoxicillin|azithromycin|pantoprazole|omeprazole|ibuprofen|cetirizine|losartan|telmisartan|glimepiride|ors|levothyroxine)\b(?:\s+(\d+\s*(?:mg|mcg|ml|g)))?/gi;
  for (const match of raw.matchAll(medRegex)) {
    medicines.push({
      name: match[1],
      dosagePrinted: match[2] || '',
      frequencyPrinted: '',
      durationPrinted: '',
      instructionsPrinted: '',
    });
  }

  const hasHindi = /[\u0900-\u097F]/.test(raw);
  const language = hasHindi ? 'hi' : preferredLanguage || 'en';
  const documentType =
    testResults.length > 0
      ? 'lab_report'
      : medicines.length > 0
      ? 'prescription'
      : file
      ? 'other'
      : 'voice_or_text';

  const summary = file && !raw
    ? `Uploaded file "${file.originalname}" ready for review. Please edit or type the key values if image extraction was unavailable.`
    : raw || 'No text detected. Please type or edit what you would like SwasthSaathi to explain.';

  return IntakeOutputSchema.parse({
    language,
    documentType,
    summary,
    testResults,
    medicines,
    symptoms: [],
    patientContext: { ageRange: 'adult', relation: 'self' },
    needsUserConfirmation: true,
    extractionConfidence: raw ? 'medium' : 'low',
  });
}

export async function runIntakeAgent({
  text = '',
  file = null,
  preferredLanguage = 'en',
}) {
  if (!isLlmConfigured()) {
    return deterministicIntakeFallback({ text, file, preferredLanguage });
  }

  const imageParts = [];
  if (file?.buffer && file?.mimetype) {
    imageParts.push({
      mimeType: file.mimetype,
      base64Data: file.buffer.toString('base64'),
    });
  }

  const userPrompt = [
    `User preferred language hint: ${preferredLanguage}`,
    file ? `Attached file: ${file.originalname} (${file.mimetype})` : 'No file attached.',
    wrapUntrustedData('USER_AND_DOCUMENT_TEXT', text || '(No additional typed text; inspect attached image/PDF if provided)'),
  ].join('\n\n');

  try {
    return await generateStructured({
      systemPrompt: `You are SwasthSaathi's Intake Agent.
Your job is to extract structured health-document information from voice transcripts, typed descriptions, lab report photos, prescription photos, medicine strips, or PDFs so the user can review "Here is what I understood" and correct mistakes BEFORE explanation.
Extract:
- language: ISO code of the user's spoken/written text (e.g. "hi", "en", "bn", "ta", etc., defaulting to "${preferredLanguage}")
- documentType: "lab_report", "prescription", "medicine_strip", "voice_or_text", or "other"
- summary: short 1-2 sentence plain summary of what was found, in "${preferredLanguage}" or the user's language
- testResults: every test name, numeric/text value, unit, and printed reference range if visible
- medicines: every medicine name, printed dosage, frequency, duration, and instructions exactly as printed (do NOT invent missing doses)
- symptoms: any symptoms mentioned by the user
- patientContext: { ageRange (e.g. adult_male, adult_female, child, senior, adult), relation (self, parent, child, family) }
- needsUserConfirmation: true
- extractionConfidence: "high", "medium", or "low"
${PROMPT_INJECTION_GUARD}`,
      userPrompt,
      imageParts,
      jsonSchema: IntakeJsonSchema,
      zodSchema: IntakeOutputSchema,
      temperature: 0.1,
    });
  } catch {
    return deterministicIntakeFallback({ text, file, preferredLanguage });
  }
}
