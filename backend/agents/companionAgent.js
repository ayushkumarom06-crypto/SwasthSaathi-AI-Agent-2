import { z } from 'zod';
import { generateWithTools } from '../llmClient.js';
import { isLlmConfigured } from '../config/env.js';
import { executeTool, getToolDeclarations } from '../tools/registry.js';
import { PROMPT_INJECTION_GUARD, wrapUntrustedData } from './framework.js';

export const CompanionOutputSchema = z.object({
  tone: z.enum(['fun', 'serious']),
  companionLine: z.string(),
  reactionState: z.enum(['idle', 'speaking', 'celebrating', 'concerned']),
  includedJoke: z.boolean().default(false),
  funFact: z.string().optional(),
});

const SERIOUS_INTENTS = new Set([
  'emergency',
  'report_explain',
  'prescription_explain',
  'care_navigation',
  'medication',
  'first_aid',
  'wellbeing',
]);

export async function runCompanionAgent({
  message = '',
  intent = 'casual',
  language = 'en',
  isEmergency = false,
  disableFun = false,
  companionName = 'Saathi',
  personality = 60,
}) {
  const mustBeSerious = isEmergency || disableFun || SERIOUS_INTENTS.has(intent);
  const askedForJoke = /\b(joke|funny|laugh|pun|chutkula|hasao)\b|चुटकुला|हंसा/i.test(message);
  const askedForFact = /\b(fact|did you know|trivia|tathya)\b|रोचक तथ्य/i.test(message);

  if (mustBeSerious) {
    const isHindi = String(language).toLowerCase().startsWith('hi');
    const line = isEmergency
      ? isHindi
        ? `${companionName}: कृपया तुरंत मदद लें — आपकी सुरक्षा सबसे ज़रूरी है।`
        : `${companionName}: Please get emergency help right away — your safety comes first.`
      : isHindi
      ? `${companionName}: मैं ध्यान से सुन रहा हूँ। कृपया अपने डॉक्टर से भी पुष्टि करें।`
      : `${companionName}: I am right here with you. Take it one step at a time and check with your doctor.`;

    return {
      output: CompanionOutputSchema.parse({
        tone: 'serious',
        companionLine: line,
        reactionState: isEmergency ? 'concerned' : 'speaking',
        includedJoke: false,
      }),
      toolCalls: [],
    };
  }

  // Light / casual / quiz topics only
  if (!isLlmConfigured()) {
    const toolCalls = [];
    if (askedForJoke) {
      const started = Date.now();
      const joke = await executeTool('getJoke', {});
      toolCalls.push({
        tool_name: 'getJoke',
        input: {},
        output: joke,
        status: 'completed',
        duration_ms: Date.now() - started,
      });
      return {
        output: CompanionOutputSchema.parse({
          tone: 'fun',
          companionLine: `${joke.setup} ${joke.punchline}`,
          reactionState: 'celebrating',
          includedJoke: true,
        }),
        toolCalls,
      };
    }

    const started = Date.now();
    const fact = await executeTool('getFunFact', {});
    toolCalls.push({
      tool_name: 'getFunFact',
      input: {},
      output: fact,
      status: 'completed',
      duration_ms: Date.now() - started,
    });
    return {
      output: CompanionOutputSchema.parse({
        tone: 'fun',
        companionLine: askedForFact
          ? `Did you know? ${fact.fact}`
          : `${companionName}: Glad to chat! Here is a quick science tidbit: ${fact.fact}`,
        reactionState: 'speaking',
        includedJoke: false,
        funFact: fact.fact,
      }),
      toolCalls,
    };
  }

  try {
    const tools = getToolDeclarations(['getFunFact', 'getJoke']);
    const { text, toolCallsExecuted } = await generateWithTools({
      systemPrompt: `You are ${companionName}, SwasthSaathi's friendly companion mascot (personality=${personality}/100 where 0=calm, 100=playful).
Write ONE short, warm sentence (under 30 words) in language "${language}".
Rules:
- Only call getJoke if the user explicitly asked for a joke or on a lighthearted casual greeting.
- Call getFunFact if sharing a quick "Did you know?" fact fits nicely.
- NEVER joke about illness, pain, worry, or stress.
${PROMPT_INJECTION_GUARD}`,
      userPrompt: `Intent: ${intent}\nUser message: ${wrapUntrustedData('USER_DATA', message)}`,
      tools,
      toolExecutor: executeTool,
      maxToolRounds: 2,
      temperature: 0.5,
    });

    return {
      output: CompanionOutputSchema.parse({
        tone: 'fun',
        companionLine: text.trim().slice(0, 240),
        reactionState: askedForJoke ? 'celebrating' : 'speaking',
        includedJoke: toolCallsExecuted.some((t) => t.tool_name === 'getJoke'),
      }),
      toolCalls: toolCallsExecuted,
    };
  } catch {
    return {
      output: CompanionOutputSchema.parse({
        tone: 'fun',
        companionLine: `${companionName}: Wishing you a healthy and bright day!`,
        reactionState: 'idle',
        includedJoke: false,
      }),
      toolCalls: [],
    };
  }
}
