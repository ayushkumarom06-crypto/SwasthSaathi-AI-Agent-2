import { GoogleGenAI } from '@google/genai';
import { env, isLlmConfigured } from './config/env.js';

let geminiClient = null;

function getGeminiClient() {
  if (!isLlmConfigured()) {
    throw new LlmError(
      'LLM_NOT_CONFIGURED',
      'LLM API key is not configured. Please set LLM_API_KEY in backend/.env.'
    );
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({ apiKey: env.LLM_API_KEY });
  }
  return geminiClient;
}

export class LlmError extends Error {
  constructor(code, message, cause = null) {
    super(message);
    this.name = 'LlmError';
    this.code = code;
    this.cause = cause;
  }
}

/**
 * Sleep helper for single transient retry.
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Determines if an error is transient (rate limit, timeout, 5xx) and worth retrying once.
 */
function isTransientError(err) {
  const msg = String(err?.message || '').toLowerCase();
  const status = err?.status || err?.statusCode || err?.response?.status;
  return (
    status === 429 ||
    status === 503 ||
    status === 502 ||
    status === 500 ||
    msg.includes('429') ||
    msg.includes('rate limit') ||
    msg.includes('quota') ||
    msg.includes('temporarily') ||
    msg.includes('timeout')
  );
}

/**
 * Strips optional markdown code fences before JSON.parse.
 */
function extractJsonString(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new LlmError('EMPTY_RESPONSE', 'Model returned an empty response.');
  }
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

/**
 * Builds Gemini contents array from userPrompt and optional multimodal parts.
 * imageParts: Array<{ mimeType: string, base64Data: string }>
 */
function buildGeminiParts(userPrompt, imageParts = []) {
  const parts = [];
  for (const img of imageParts) {
    if (img?.base64Data && img?.mimeType) {
      parts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.base64Data,
        },
      });
    }
  }
  if (userPrompt) {
    parts.push({ text: userPrompt });
  }
  return parts;
}

/**
 * Converts OpenAI-compatible JSON Schema to Gemini responseSchema / parameters format
 * by stripping unsupported fields like $schema or additionalProperties.
 */
function sanitizeSchemaForGemini(schema) {
  if (!schema || typeof schema !== 'object') return schema;
  if (Array.isArray(schema)) return schema.map(sanitizeSchemaForGemini);

  const cleaned = {};
  for (const [key, val] of Object.entries(schema)) {
    if (key === '$schema' || key === 'additionalProperties' || key === 'default') continue;
    cleaned[key] = sanitizeSchemaForGemini(val);
  }
  return cleaned;
}

/**
 * Executes an LLM call with one automatic retry on transient failure.
 */
async function withSingleRetry(fn) {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof LlmError && err.code === 'LLM_NOT_CONFIGURED') {
      throw err;
    }
    if (isTransientError(err)) {
      await sleep(900);
      return await fn();
    }
    throw err;
  }
}

/**
 * OpenAI-compatible REST fallback if LLM_PROVIDER=openai.
 */
async function callOpenAiChat({
  systemPrompt,
  userPrompt,
  imageParts = [],
  jsonMode = false,
  temperature = 0.3,
}) {
  if (!isLlmConfigured()) {
    throw new LlmError('LLM_NOT_CONFIGURED', 'LLM API key is not configured.');
  }

  const userContent = [];
  if (userPrompt) {
    userContent.push({ type: 'text', text: userPrompt });
  }
  for (const img of imageParts) {
    if (img?.base64Data && img?.mimeType && img.mimeType.startsWith('image/')) {
      userContent.push({
        type: 'image_url',
        image_url: { url: `data:${img.mimeType};base64,${img.base64Data}` },
      });
    }
  }

  const body = {
    model: env.LLM_MODEL || 'gpt-4o-mini',
    temperature,
    messages: [
      ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
      { role: 'user', content: userContent.length === 1 && userContent[0].type === 'text' ? userPrompt : userContent },
    ],
  };

  if (jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.LLM_API_KEY}`,
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    const err = new LlmError('PROVIDER_ERROR', `OpenAI API error ${resp.status}: ${errText}`);
    err.status = resp.status;
    throw err;
  }

  const data = await resp.json();
  return data?.choices?.[0]?.message?.content || '';
}

/**
 * Generates plain text output from the configured LLM.
 */
export async function generateText({
  systemPrompt,
  userPrompt,
  imageParts = [],
  temperature = 0.3,
  model = env.LLM_MODEL,
}) {
  return withSingleRetry(async () => {
    if (env.LLM_PROVIDER === 'openai') {
      const text = await callOpenAiChat({ systemPrompt, userPrompt, imageParts, temperature });
      if (!text) throw new LlmError('EMPTY_RESPONSE', 'Model returned empty text.');
      return text;
    }

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model,
      contents: [{ role: 'user', parts: buildGeminiParts(userPrompt, imageParts) }],
      config: {
        systemInstruction: systemPrompt,
        temperature,
      },
    });

    const text = response?.text;
    if (!text) {
      throw new LlmError('EMPTY_RESPONSE', 'Gemini returned an empty response.');
    }
    return text;
  });
}

/**
 * Generates strict JSON validated against a Zod schema.
 * Retries once if JSON parsing or Zod validation fails.
 */
export async function generateStructured({
  systemPrompt,
  userPrompt,
  imageParts = [],
  jsonSchema = null,
  zodSchema,
  temperature = 0.2,
  model = env.LLM_MODEL,
}) {
  const attemptCall = async (extraInstruction = '') => {
    const promptWithReminder = extraInstruction
      ? `${userPrompt}\n\n[FORMAT CORRECTION]: ${extraInstruction}`
      : userPrompt;

    if (env.LLM_PROVIDER === 'openai') {
      const raw = await callOpenAiChat({
        systemPrompt: `${systemPrompt}\nRespond ONLY with valid JSON.`,
        userPrompt: promptWithReminder,
        imageParts,
        jsonMode: true,
        temperature,
      });
      return raw;
    }

    const ai = getGeminiClient();
    const config = {
      systemInstruction: systemPrompt,
      temperature,
      responseMimeType: 'application/json',
    };
    if (jsonSchema) {
      config.responseSchema = sanitizeSchemaForGemini(jsonSchema);
    }

    const response = await ai.models.generateContent({
      model,
      contents: [{ role: 'user', parts: buildGeminiParts(promptWithReminder, imageParts) }],
      config,
    });

    return response?.text || '';
  };

  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const rawText = await withSingleRetry(() =>
        attemptCall(
          attempt === 1
            ? 'Previous output failed JSON/schema validation. Return strictly valid JSON matching all required fields.'
            : ''
        )
      );
      const cleanJson = extractJsonString(rawText);
      const parsed = JSON.parse(cleanJson);
      if (zodSchema) {
        const result = zodSchema.safeParse(parsed);
        if (!result.success) {
          throw new LlmError(
            'SCHEMA_VALIDATION_ERROR',
            `JSON failed schema validation: ${JSON.stringify(result.error.flatten().fieldErrors)}`
          );
        }
        return result.data;
      }
      return parsed;
    } catch (err) {
      lastError = err;
      if (err instanceof LlmError && err.code === 'LLM_NOT_CONFIGURED') {
        throw err;
      }
    }
  }

  throw lastError instanceof LlmError
    ? lastError
    : new LlmError('STRUCTURED_OUTPUT_FAILED', lastError?.message || 'Failed to produce valid structured output.');
}

/**
 * Generates text/JSON using native model function calling.
 * Executes tools via `toolExecutor(name, args)` and returns `{ text, toolCallsExecuted }`.
 */
export async function generateWithTools({
  systemPrompt,
  userPrompt,
  imageParts = [],
  tools = [],
  toolExecutor,
  maxToolRounds = 4,
  temperature = 0.2,
  model = env.LLM_MODEL,
}) {
  if (env.LLM_PROVIDER === 'openai') {
    // Graceful text generation fallback for OpenAI if configured without function-calling loop
    const text = await generateText({ systemPrompt, userPrompt, imageParts, temperature, model });
    return { text, toolCallsExecuted: [] };
  }

  const ai = getGeminiClient();
  const functionDeclarations = tools.map((t) => ({
    name: t.name,
    description: t.description,
    parameters: sanitizeSchemaForGemini(t.parameters),
  }));

  const contents = [
    {
      role: 'user',
      parts: buildGeminiParts(userPrompt, imageParts),
    },
  ];

  const toolCallsExecuted = [];

  for (let round = 0; round < maxToolRounds; round++) {
    const response = await withSingleRetry(() =>
      ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction: systemPrompt,
          temperature,
          ...(functionDeclarations.length > 0 ? { tools: [{ functionDeclarations }] } : {}),
        },
      })
    );

    const candidate = response?.candidates?.[0];
    const modelParts = candidate?.content?.parts || [];
    const functionCalls = response?.functionCalls || modelParts.filter((p) => p.functionCall).map((p) => p.functionCall);

    if (!functionCalls || functionCalls.length === 0) {
      const text = response?.text || modelParts.map((p) => p.text || '').join('').trim();
      if (!text) {
        throw new LlmError('EMPTY_RESPONSE', 'Model returned neither text nor tool calls.');
      }
      return { text, toolCallsExecuted };
    }

    // Append model turn containing function calls
    contents.push({
      role: 'model',
      parts: modelParts,
    });

    // Execute every requested function call via toolExecutor (Zod-validated + logged)
    const responseParts = [];
    for (const fc of functionCalls) {
      const started = Date.now();
      let toolResult;
      let status = 'completed';
      try {
        toolResult = await toolExecutor(fc.name, fc.args || {});
      } catch (err) {
        status = 'failed';
        toolResult = { error: err.message || 'Tool execution failed' };
      }
      const durationMs = Date.now() - started;

      toolCallsExecuted.push({
        tool_name: fc.name,
        input: fc.args || {},
        output: toolResult,
        status,
        duration_ms: durationMs,
      });

      responseParts.push({
        functionResponse: {
          name: fc.name,
          response: { result: toolResult },
        },
      });
    }

    contents.push({
      role: 'user',
      parts: responseParts,
    });
  }

  // Final wrap-up call if maxToolRounds reached without final text
  const finalResponse = await withSingleRetry(() =>
    ai.models.generateContent({
      model,
      contents: [
        ...contents,
        {
          role: 'user',
          parts: [{ text: 'Please summarize your findings clearly for the user using only the tool results gathered so far.' }],
        },
      ],
      config: {
        systemInstruction: systemPrompt,
        temperature,
      },
    })
  );

  return {
    text: finalResponse?.text || 'I gathered the available information, please consult your doctor for details.',
    toolCallsExecuted,
  };
}
