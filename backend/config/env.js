import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config();

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  LLM_PROVIDER: z.enum(['gemini', 'openai']).default('gemini'),
  LLM_API_KEY: z.string().default(''),
  LLM_MODEL: z.string().default('gemini-2.5-flash'),
  SUPABASE_URL: z.string().default(''),
  SUPABASE_ANON_KEY: z.string().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().default(''),
  DEMO_USER_EMAIL: z.string().default('demo@swasthsaathi.local'),
  DEMO_USER_PASSWORD: z.string().default('DemoUser@2026!'),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

export function isLlmConfigured() {
  return Boolean(
    env.LLM_API_KEY &&
      !env.LLM_API_KEY.includes('your_') &&
      env.LLM_API_KEY.trim().length > 8
  );
}

export function isSupabaseConfigured() {
  return Boolean(
    env.SUPABASE_URL &&
      !env.SUPABASE_URL.includes('your-project-ref') &&
      env.SUPABASE_SERVICE_ROLE_KEY &&
      !env.SUPABASE_SERVICE_ROLE_KEY.includes('your_')
  );
}
