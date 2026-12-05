import { z } from 'zod';
import { generateStructured } from '../llmClient.js';
import { isLlmConfigured } from '../config/env.js';
import { PROMPT_INJECTION_GUARD, wrapUntrustedData } from './framework.js';

export const SafetyTriageOutputSchema = z.object({
  isEmergency: z.boolean(),
  redFlagsFound: z.array(z.string()).default([]),
  severity: z.enum(['none', 'moderate_distress', 'emergency']),
  disableFun: z.boolean(),
  emergencyMessage: z.string(),
  helplineNote: z.string(),
});

const SafetyTriageJsonSchema = {
  type: 'object',
  properties: {
    isEmergency: { type: 'boolean' },
    redFlagsFound: { type: 'array', items: { type: 'string' } },
    severity: { type: 'string', enum: ['none', 'moderate_distress', 'emergency'] },
    disableFun: { type: 'boolean' },
    emergencyMessage: { type: 'string' },
    helplineNote: { type: 'string' },
  },
  required: ['isEmergency', 'redFlagsFound', 'severity', 'disableFun', 'emergencyMessage', 'helplineNote'],
};

const EMERGENCY_PATTERNS = [
  { flag: 'chest_pain', regex: /\b(chest pain|crushing chest|heart attack|sine me dard|seene mein dard)\b|सीने में दर्द|छाती में दर्द/i },
  { flag: 'breathing_difficulty', regex: /\b(can'?t breathe|cannot breathe|trouble breathing|difficulty breathing|shortness of breath|gasping|saans lene me|saans phool)\b|सांस लेने में (दिक्कत|तकलीफ|परेशानी)|साँस नहीं आ/i },
  { flag: 'stroke_signs', regex: /\b(face drooping|arm weakness|slurred speech|sudden numbness|stroke|lakwa)\b|लकवा|मुंह टेढ़ा/i },
  { flag: 'severe_bleeding', regex: /\b(severe bleeding|heavy bleeding|won'?t stop bleeding|vomiting blood|coughing blood|khoon beh|bahut khoon)\b|बहुत खून बह रहा|खून की उल्टी/i },
  { flag: 'self_harm', regex: /\b(suicide|kill myself|end my life|want to die|self harm|self-harm|hurt myself)\b|आत्महत्या|मर जाना चाहता|जीना नहीं चाहता/i },
  { flag: 'unconscious_seizure', regex: /\b(unconscious|not waking up|fainted and not waking|seizure|fits|convulsion|behosh)\b|बेहोश|दौरा पड़/i },
  { flag: 'anaphylaxis_poison_snakebite', regex: /\b(throat swelling|swollen tongue|snake ?bite|swallowed poison|overdose|saap ne kata|zeher)\b|सांप ने काट|जहर खा/i },
];

const DISTRESS_PATTERNS =
  /\b(pain|hurt|ache|sick|ill|fever|worried|scared|anxious|stress|depressed|sad|crying|bleeding|dizzy|vomiting|dard|bukhar|chinta|pareshaan)\b|दर्द|बुखार|चिंता|परेशान|तबीयत खराब/i;

function getDefaultEmergencyCopy(language = 'en', redFlags = []) {
  const isHindi = String(language).toLowerCase().startsWith('hi');
  if (isHindi) {
    return {
      emergencyMessage:
        'यह स्थिति गंभीर या आपातकालीन हो सकती है। कृपया अभी नजदीकी अस्पताल के इमरजेंसी विभाग में जाएं या तुरंत स्थानीय आपातकालीन नंबर (भारत में 108 या 112) पर कॉल करें। अगर आप अकेले हैं तो तुरंत किसी परिवारजन या पड़ोसी को बुलाएं।',
      helplineNote:
        'आपातकालीन एम्बुलेंस: 108 / 112 (भारत) | मानसिक स्वास्थ्य सहायता (Tele-MANAS): 14416 / 1800-891-4416',
    };
  }
  const hasSelfHarm = redFlags.includes('self_harm');
  return {
    emergencyMessage: hasSelfHarm
      ? 'I am really glad you reached out, and your safety matters deeply. Please seek emergency care now, contact a trusted family member or friend nearby, or call your local emergency number (112 / 108 in India, 911 in the US, 999 in the UK) or a crisis helpline right away.'
      : 'This may be a medical emergency. Please seek emergency medical care right now or call your local emergency number immediately (such as 108 or 112 in India, 911 in the US, or 999 in the UK). Do not wait to see if symptoms pass, and ask someone nearby to stay with you.',
    helplineNote: hasSelfHarm
      ? 'India Tele-MANAS: 14416 or 1800-891-4416 | Kiran: 1800-599-0019 | Emergency: 112 / 108'
      : 'Emergency Ambulance: 108 / 112 (India) or your local emergency service.',
  };
}

export async function runSafetyTriageAgent({ text, language = 'en' }) {
  const inputText = String(text || '').trim();
  const matchedFlags = EMERGENCY_PATTERNS.filter((p) => p.regex.test(inputText)).map((p) => p.flag);
  const mentionsDistress = DISTRESS_PATTERNS.test(inputText);

  // Fast deterministic override so emergencies are NEVER missed even if LLM fails or is unconfigured
  if (matchedFlags.length > 0) {
    const copy = getDefaultEmergencyCopy(language, matchedFlags);
    if (isLlmConfigured()) {
      try {
        const llmEmergency = await generateStructured({
          systemPrompt: `You are SwasthSaathi's Safety Triage Agent. Red-flag emergency signs were detected (${matchedFlags.join(', ')}).
Write a calm, deeply supportive, urgent emergency escalation message in language "${language}" telling the person to seek emergency care immediately / call local emergency services (108/112 in India or local emergency number). Never diagnose.
${PROMPT_INJECTION_GUARD}`,
          userPrompt: wrapUntrustedData('USER_DATA', inputText),
          jsonSchema: SafetyTriageJsonSchema,
          zodSchema: SafetyTriageOutputSchema,
          temperature: 0.1,
        });
        return {
          ...llmEmergency,
          isEmergency: true,
          severity: 'emergency',
          disableFun: true,
          redFlagsFound: Array.from(new Set([...matchedFlags, ...(llmEmergency.redFlagsFound || [])])),
        };
      } catch {
        // Fall through to deterministic copy
      }
    }
    return SafetyTriageOutputSchema.parse({
      isEmergency: true,
      redFlagsFound: matchedFlags,
      severity: 'emergency',
      disableFun: true,
      emergencyMessage: copy.emergencyMessage,
      helplineNote: copy.helplineNote,
    });
  }

  if (!isLlmConfigured() || !inputText) {
    return SafetyTriageOutputSchema.parse({
      isEmergency: false,
      redFlagsFound: [],
      severity: mentionsDistress ? 'moderate_distress' : 'none',
      disableFun: mentionsDistress,
      emergencyMessage: '',
      helplineNote: '',
    });
  }

  try {
    const result = await generateStructured({
      systemPrompt: `You are SwasthSaathi's Safety Triage Agent. Scan the user's message for ANY red-flag emergency symptoms:
- Chest pain/pressure, severe shortness of breath, sudden weakness/numbness/facial droop/slurred speech (stroke), severe or uncontrolled bleeding, fainting/unconsciousness, seizures, severe allergic reaction (throat/tongue swelling), poisoning, snakebite, suicidal thoughts or self-harm intent, severe dehydration in infants.
Also check if the user mentions ANY pain, illness, worry, stress, or distress (if so, set disableFun: true and severity: "moderate_distress").
If an emergency is detected, respond in language "${language}" with clear, supportive "seek emergency care now / call local emergency number (108/112 in India or local equivalent)" in emergencyMessage.
${PROMPT_INJECTION_GUARD}`,
      userPrompt: wrapUntrustedData('USER_DATA', inputText),
      jsonSchema: SafetyTriageJsonSchema,
      zodSchema: SafetyTriageOutputSchema,
      temperature: 0.1,
    });

    if (result.isEmergency) {
      return { ...result, severity: 'emergency', disableFun: true };
    }
    if (mentionsDistress) {
      return { ...result, disableFun: true, severity: result.severity === 'none' ? 'moderate_distress' : result.severity };
    }
    return result;
  } catch {
    return SafetyTriageOutputSchema.parse({
      isEmergency: false,
      redFlagsFound: [],
      severity: mentionsDistress ? 'moderate_distress' : 'none',
      disableFun: mentionsDistress,
      emergencyMessage: '',
      helplineNote: '',
    });
  }
}
