import {
  lookupReferenceRange,
  LookupReferenceRangeInputSchema,
  lookupMedicineInfo,
  LookupMedicineInfoInputSchema,
  searchHealthSchemes,
  SearchHealthSchemesInputSchema,
  getFirstAid,
  GetFirstAidInputSchema,
  getFunFact,
  GetFunFactInputSchema,
  getJoke,
  GetJokeInputSchema,
} from './kbTools.js';
import {
  saveMedication,
  SaveMedicationInputSchema,
  getMedications,
  GetMedicationsInputSchema,
  scheduleReminder,
  ScheduleReminderInputSchema,
  getProfile,
  GetProfileInputSchema,
  updateProfile,
  UpdateProfileInputSchema,
} from './supabaseTools.js';
import {
  getQuizQuestions,
  GetQuizQuestionsInputSchema,
  submitQuizAnswer,
  SubmitQuizAnswerInputSchema,
} from './quizTools.js';

/**
 * Central tool registry supporting model function calling with Zod validation.
 * Step 4 & 6 will register additional Care Navigator, Medication, Companion, and Quiz tools here.
 */
const toolMap = new Map();

export function registerTool({ name, description, parameters, inputSchema, handler }) {
  toolMap.set(name, { name, description, parameters, inputSchema, handler });
}

registerTool({
  name: 'lookupReferenceRange',
  description:
    'Look up standard lab reference ranges, plain-language meaning, and doctor questions for a lab test or vital sign from the curated knowledge base.',
  parameters: {
    type: 'object',
    properties: {
      testName: {
        type: 'string',
        description: 'Name of the lab test or vital sign (e.g., Hemoglobin, HbA1c, Fasting Blood Sugar, TSH, Creatinine).',
      },
      ageRange: {
        type: 'string',
        description: 'Optional age/sex context such as adult_male, adult_female, child, senior, or default.',
      },
    },
    required: ['testName'],
  },
  inputSchema: LookupReferenceRangeInputSchema,
  handler: lookupReferenceRange,
});

registerTool({
  name: 'lookupMedicineInfo',
  description:
    'Look up plain-language purpose and general safety precautions for a medicine from the curated knowledge base. Never gives dosing advice.',
  parameters: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description: 'Generic or common brand name of the medicine (e.g., Metformin, Paracetamol, Amlodipine, Dolo).',
      },
    },
    required: ['name'],
  },
  inputSchema: LookupMedicineInfoInputSchema,
  handler: lookupMedicineInfo,
});

registerTool({
  name: 'searchHealthSchemes',
  description:
    'Search the curated public health schemes knowledge base by health need, age group, or region to find matching government schemes, eligibility, and required documents.',
  parameters: {
    type: 'object',
    properties: {
      need: { type: 'string', description: 'Health need or topic (e.g., pregnancy, diabetes, hospital, dialysis, child, medicine).' },
      ageRange: { type: 'string', description: 'Age range (child, adult, senior).' },
      region: { type: 'string', description: 'State or rural/urban region.' },
    },
  },
  inputSchema: SearchHealthSchemesInputSchema,
  handler: searchHealthSchemes,
});

registerTool({
  name: 'getFirstAid',
  description:
    'Look up step-by-step first aid guidance, what NOT to do, and emergency escalation triggers from the curated knowledge base.',
  parameters: {
    type: 'object',
    properties: {
      topic: { type: 'string', description: 'First aid topic (e.g., burns, cuts, choking, fainting, fever, heatstroke, snakebite).' },
    },
    required: ['topic'],
  },
  inputSchema: GetFirstAidInputSchema,
  handler: getFirstAid,
});

registerTool({
  name: 'saveMedication',
  description: 'Save a medication schedule to the user tracker.',
  parameters: {
    type: 'object',
    properties: {
      name: { type: 'string' },
      dosage: { type: 'string' },
      schedule: { type: 'array', items: { type: 'string' } },
    },
    required: ['name'],
  },
  inputSchema: SaveMedicationInputSchema,
  handler: saveMedication,
});

registerTool({
  name: 'getMedications',
  description: 'Retrieve the user saved medications and reminders.',
  parameters: { type: 'object', properties: {} },
  inputSchema: GetMedicationsInputSchema,
  handler: getMedications,
});

registerTool({
  name: 'scheduleReminder',
  description: 'Schedule a reminder time for a saved medication.',
  parameters: {
    type: 'object',
    properties: {
      medicationId: { type: 'string' },
      remindAt: { type: 'string' },
    },
    required: ['medicationId', 'remindAt'],
  },
  inputSchema: ScheduleReminderInputSchema,
  handler: scheduleReminder,
});

registerTool({
  name: 'getProfile',
  description: 'Get the user profile (ageRange, region, preferredLanguage).',
  parameters: { type: 'object', properties: {} },
  inputSchema: GetProfileInputSchema,
  handler: getProfile,
});

registerTool({
  name: 'updateProfile',
  description: 'Update user profile preferences.',
  parameters: {
    type: 'object',
    properties: {
      displayName: { type: 'string' },
      preferredLanguage: { type: 'string' },
      ageRange: { type: 'string' },
      region: { type: 'string' },
    },
  },
  inputSchema: UpdateProfileInputSchema,
  handler: updateProfile,
});

registerTool({
  name: 'getFunFact',
  description: 'Get a clean, kid-and-family-friendly science or health "Did you know?" fact.',
  parameters: {
    type: 'object',
    properties: {
      category: { type: 'string', description: 'Optional topic such as Nutrition, Human Body, Space, Nature.' },
    },
  },
  inputSchema: GetFunFactInputSchema,
  handler: getFunFact,
});

registerTool({
  name: 'getJoke',
  description: 'Get a clean, friendly pun/joke ONLY when user asked for one or on light idle topics (never during pain, illness, stress, or emergencies).',
  parameters: { type: 'object', properties: {} },
  inputSchema: GetJokeInputSchema,
  handler: getJoke,
});

registerTool({
  name: 'getQuizQuestions',
  description: 'Fetch general science and health-literacy Brain Boost quiz questions by category and difficulty.',
  parameters: {
    type: 'object',
    properties: {
      category: { type: 'string' },
      difficulty: { type: 'string', enum: ['all', 'easy', 'medium', 'hard'] },
      count: { type: 'number' },
      dailyChallenge: { type: 'boolean' },
    },
  },
  inputSchema: GetQuizQuestionsInputSchema,
  handler: getQuizQuestions,
});

registerTool({
  name: 'submitQuizAnswer',
  description: 'Grade a Brain Boost quiz answer and compute XP, streak, and badges server-side.',
  parameters: {
    type: 'object',
    properties: {
      questionId: { type: 'string' },
      selectedIndex: { type: 'number' },
      isDailyChallenge: { type: 'boolean' },
    },
    required: ['questionId', 'selectedIndex'],
  },
  inputSchema: SubmitQuizAnswerInputSchema,
  handler: submitQuizAnswer,
});

export function getToolDeclarations(names = null) {
  const list = [];
  for (const [name, tool] of toolMap.entries()) {
    if (!names || names.includes(name)) {
      list.push({
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      });
    }
  }
  return list;
}

export async function executeTool(name, rawArgs = {}, context = {}) {
  const tool = toolMap.get(name);
  if (!tool) {
    throw new Error(`Unknown tool: ${name}`);
  }
  const validatedInput = tool.inputSchema.parse(rawArgs);
  return await tool.handler(validatedInput, context);
}
