import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');

const referenceRangesData = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'reference_ranges.json'), 'utf8')
);
const medicinesData = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'medicines.json'), 'utf8')
);
const schemesData = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'schemes.json'), 'utf8')
);
const firstAidData = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'first_aid.json'), 'utf8')
);
const funFactsData = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'fun_facts.json'), 'utf8')
);
const jokesData = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'jokes.json'), 'utf8')
);

// --- Schemas ---

export const LookupReferenceRangeInputSchema = z.object({
  testName: z.string().min(1, 'testName is required'),
  ageRange: z.string().optional().default('default'),
});

export const LookupReferenceRangeOutputSchema = z.object({
  found: z.boolean(),
  entryId: z.string().nullable(),
  testName: z.string(),
  unit: z.string().optional(),
  selectedRange: z
    .object({
      min: z.number(),
      max: z.number(),
      borderlineLow: z.number().optional(),
      borderlineHigh: z.number().optional(),
    })
    .nullable(),
  plainMeaning: z.string().optional(),
  lowNote: z.string().optional(),
  highNote: z.string().optional(),
  questionsForDoctor: z.array(z.string()).default([]),
  citation: z.string(),
  message: z.string().optional(),
});

export const LookupMedicineInfoInputSchema = z.object({
  name: z.string().min(1, 'medicine name is required'),
});

export const LookupMedicineInfoOutputSchema = z.object({
  found: z.boolean(),
  entryId: z.string().nullable(),
  name: z.string(),
  category: z.string().optional(),
  purpose: z.string().optional(),
  generalPrecautions: z.string().optional(),
  askDoctorOrPharmacist: z.string(),
  citation: z.string(),
  message: z.string().optional(),
});

// --- Helpers ---

function normalizeQuery(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9+]+/g, ' ')
    .trim();
}

function findBestEntry(dataset, nameField, query) {
  const q = normalizeQuery(query);
  if (!q) return null;

  // 1. Exact alias or name match
  for (const item of dataset) {
    const main = normalizeQuery(item[nameField]);
    if (main === q) return item;
    if (Array.isArray(item.aliases)) {
      for (const alias of item.aliases) {
        if (normalizeQuery(alias) === q) return item;
      }
    }
  }

  // 2. Partial match
  for (const item of dataset) {
    const main = normalizeQuery(item[nameField]);
    if (main.includes(q) || q.includes(main)) return item;
    if (Array.isArray(item.aliases)) {
      for (const alias of item.aliases) {
        const na = normalizeQuery(alias);
        if (na.length >= 2 && (q.includes(na) || na.includes(q))) {
          return item;
        }
      }
    }
  }

  return null;
}

// --- Tool Implementations ---

export function lookupReferenceRange(rawInput) {
  const input = LookupReferenceRangeInputSchema.parse(rawInput);
  const entry = findBestEntry(referenceRangesData, 'testName', input.testName);

  if (!entry) {
    return LookupReferenceRangeOutputSchema.parse({
      found: false,
      entryId: null,
      testName: input.testName,
      selectedRange: null,
      questionsForDoctor: ['Could you explain what this test measures and what range applies to me?'],
      citation: 'reference_ranges.json (no matching entry)',
      message: `No matching reference range entry found in the knowledge base for "${input.testName}". Do not guess; tell the user to check the lab's printed reference range and ask their doctor.`,
    });
  }

  const ageKey = normalizeQuery(input.ageRange).replace(/\s+/g, '_');
  const rangeObj =
    entry.ranges[ageKey] ||
    (ageKey.includes('female') || ageKey.includes('woman') ? entry.ranges.adult_female : null) ||
    (ageKey.includes('male') || ageKey.includes('man') ? entry.ranges.adult_male : null) ||
    (ageKey.includes('child') ? entry.ranges.child : null) ||
    (ageKey.includes('senior') || ageKey.includes('elder') ? entry.ranges.senior : null) ||
    entry.ranges.default ||
    Object.values(entry.ranges)[0];

  return LookupReferenceRangeOutputSchema.parse({
    found: true,
    entryId: entry.id,
    testName: entry.testName,
    unit: entry.unit,
    selectedRange: rangeObj || null,
    plainMeaning: entry.plainMeaning,
    lowNote: entry.lowNote,
    highNote: entry.highNote,
    questionsForDoctor: entry.questionsForDoctor || [],
    citation: `reference_ranges.json#${entry.id}`,
  });
}

export function lookupMedicineInfo(rawInput) {
  const input = LookupMedicineInfoInputSchema.parse(rawInput);
  const entry = findBestEntry(medicinesData, 'name', input.name);

  if (!entry) {
    return LookupMedicineInfoOutputSchema.parse({
      found: false,
      entryId: null,
      name: input.name,
      askDoctorOrPharmacist: 'Please ask your doctor or pharmacist about this medicine, its purpose, and exact precautions.',
      citation: 'medicines.json (no matching entry)',
      message: `No matching entry found in the knowledge base for "${input.name}". Do not guess its purpose or give any dosing advice; advise asking a doctor or pharmacist.`,
    });
  }

  return LookupMedicineInfoOutputSchema.parse({
    found: true,
    entryId: entry.id,
    name: entry.name,
    category: entry.category,
    purpose: entry.purpose,
    generalPrecautions: entry.generalPrecautions,
    askDoctorOrPharmacist: entry.askDoctorOrPharmacist,
    citation: `medicines.json#${entry.id}`,
  });
}

// --- Step 4 Schemas & Tools: Health Schemes & First Aid ---

export const SearchHealthSchemesInputSchema = z.object({
  need: z.string().optional().default(''),
  ageRange: z.string().optional().default('adult'),
  region: z.string().optional().default(''),
});

export const SearchHealthSchemesOutputSchema = z.object({
  count: z.number().int(),
  schemes: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      category: z.string(),
      eligibilitySummary: z.string(),
      benefits: z.string(),
      requiredDocuments: z.array(z.string()),
      officialUrl: z.string(),
      verificationNote: z.string(),
      citation: z.string(),
    })
  ),
  message: z.string().optional(),
});

export const GetFirstAidInputSchema = z.object({
  topic: z.string().min(1, 'topic is required'),
});

export const GetFirstAidOutputSchema = z.object({
  found: z.boolean(),
  entryId: z.string().nullable(),
  topic: z.string(),
  summary: z.string().optional(),
  steps: z.array(z.string()).default([]),
  doNotDo: z.array(z.string()).default([]),
  callEmergencyTriggers: z.array(z.string()).default([]),
  emergencyNumberNote: z.string(),
  citation: z.string(),
  message: z.string().optional(),
});

export function listAllSchemes() {
  return schemesData;
}

export function listAllFirstAidTopics() {
  return firstAidData;
}

export function searchHealthSchemes(rawInput = {}) {
  const input = SearchHealthSchemesInputSchema.parse(rawInput);
  const tokens = normalizeQuery(`${input.need} ${input.region}`)
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  const ageNorm = normalizeQuery(input.ageRange);
  const ageBucket = ageNorm.includes('child')
    ? 'child'
    : ageNorm.includes('senior') || ageNorm.includes('elder') || ageNorm.includes('60') || ageNorm.includes('70')
    ? 'senior'
    : 'adult';

  const scored = schemesData.map((s) => {
    let score = 0;
    if (s.ageGroups.includes(ageBucket)) score += 2;
    const haystack = normalizeQuery(
      `${s.name} ${s.category} ${s.eligibilitySummary} ${s.benefits} ${(s.targetTags || []).join(' ')}`
    );
    for (const tok of tokens) {
      if (haystack.includes(tok)) score += 4;
    }
    return { scheme: s, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const matched =
    tokens.length > 0
      ? scored.filter((x) => x.score > 2).slice(0, 5)
      : scored.slice(0, 5);

  const finalList = (matched.length > 0 ? matched : scored.slice(0, 3)).map(({ scheme }) => ({
    id: scheme.id,
    name: scheme.name,
    category: scheme.category,
    eligibilitySummary: scheme.eligibilitySummary,
    benefits: scheme.benefits,
    requiredDocuments: scheme.requiredDocuments,
    officialUrl: scheme.officialUrl,
    verificationNote: scheme.verificationNote,
    citation: `schemes.json#${scheme.id}`,
  }));

  return SearchHealthSchemesOutputSchema.parse({
    count: finalList.length,
    schemes: finalList,
    message:
      matched.length === 0 && tokens.length > 0
        ? 'No exact keyword match; showing top general public schemes. Always verify eligibility on the official website.'
        : undefined,
  });
}

export function getFirstAid(rawInput) {
  const input = GetFirstAidInputSchema.parse(rawInput);
  const entry = findBestEntry(firstAidData, 'topic', input.topic);

  if (!entry) {
    return GetFirstAidOutputSchema.parse({
      found: false,
      entryId: null,
      topic: input.topic,
      steps: [],
      doNotDo: [],
      callEmergencyTriggers: ['Any severe pain, trouble breathing, heavy bleeding, or loss of consciousness'],
      emergencyNumberNote: 'Call 108 / 112 (India) or your local emergency service if urgent.',
      citation: 'first_aid.json (no matching entry)',
      message: `No exact first-aid guide found for "${input.topic}". Advise seeking qualified medical help or calling emergency services if urgent.`,
    });
  }

  return GetFirstAidOutputSchema.parse({
    found: true,
    entryId: entry.id,
    topic: entry.topic,
    summary: entry.summary,
    steps: entry.steps,
    doNotDo: entry.doNotDo,
    callEmergencyTriggers: entry.callEmergencyTriggers,
    emergencyNumberNote: entry.emergencyNumberNote,
    citation: `first_aid.json#${entry.id}`,
  });
}

// --- Step 5 Schemas & Tools: Fun Facts & Jokes ---

export const GetFunFactInputSchema = z.object({
  category: z.string().optional().default(''),
});

export const GetFunFactOutputSchema = z.object({
  id: z.string(),
  category: z.string(),
  fact: z.string(),
  citation: z.string(),
});

export const GetJokeInputSchema = z.object({});

export const GetJokeOutputSchema = z.object({
  id: z.string(),
  setup: z.string(),
  punchline: z.string(),
  citation: z.string(),
});

export function getFunFact(rawInput = {}) {
  const input = GetFunFactInputSchema.parse(rawInput);
  const pool = input.category
    ? funFactsData.filter((f) => f.category.toLowerCase().includes(input.category.toLowerCase()))
    : funFactsData;
  const list = pool.length > 0 ? pool : funFactsData;
  const item = list[Math.floor(Math.random() * list.length)];
  return GetFunFactOutputSchema.parse({
    ...item,
    citation: `fun_facts.json#${item.id}`,
  });
}

export function getFactOfTheDay() {
  const dayIdx = Math.floor(Date.now() / 86400000) % funFactsData.length;
  const item = funFactsData[dayIdx];
  return GetFunFactOutputSchema.parse({
    ...item,
    citation: `fun_facts.json#${item.id}`,
  });
}

export function getJoke() {
  GetJokeInputSchema.parse({});
  const item = jokesData[Math.floor(Math.random() * jokesData.length)];
  return GetJokeOutputSchema.parse({
    ...item,
    citation: `jokes.json#${item.id}`,
  });
}
