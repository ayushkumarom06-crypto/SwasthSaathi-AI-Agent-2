import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { env, isLlmConfigured, isSupabaseConfigured } from './config/env.js';
import { MEDICAL_DISCLAIMER } from './agents/framework.js';
import { createIntakeRouter } from './routes/intake.js';
import { createChatRouter } from './routes/chat.js';
import { createDocumentsRouter } from './routes/documents.js';
import { createCareRouter } from './routes/care.js';
import { createMedicationsRouter } from './routes/medications.js';
import { createDataRouter } from './routes/data.js';
import { createCompanionRouter } from './routes/companion.js';
import { createQuizRouter } from './routes/quiz.js';

const app = express();

// Security headers
app.use(helmet());

// CORS restricted to configured frontend origin (and localhost variants in dev)
const allowedOrigins = env.FRONTEND_URL.split(',').map((s) => s.trim());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin) || (env.NODE_ENV === 'development' && origin.startsWith('http://localhost:'))) {
        return callback(null, true);
      }
      return callback(new Error('CORS origin not allowed'));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '2mb' }));

// General API rate limiter
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 90,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a moment and try again.' },
});

// Stricter rate limiter for LLM-backed routes
export const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'AI guidance rate limit reached. Please pause briefly before sending another request.' },
});

app.use('/api', apiLimiter);

// File upload validation (images + PDF up to 10 MB)
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error('Unsupported file type. Please upload a JPEG, PNG, WebP image, or PDF.'));
    }
    return cb(null, true);
  },
});

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'swasthsaathi-backend',
    llmProvider: env.LLM_PROVIDER,
    llmModel: env.LLM_MODEL,
    llmConfigured: isLlmConfigured(),
    supabaseConfigured: isSupabaseConfigured(),
    disclaimer: MEDICAL_DISCLAIMER,
    timestamp: new Date().toISOString(),
  });
});

// Core AI Guidance, Care Navigator, Medications, Documents & Data Privacy Routes
app.use('/api/intake', createIntakeRouter({ aiLimiter, uploadMiddleware }));
app.use('/api/chat', createChatRouter({ aiLimiter }));
app.use('/api/documents', createDocumentsRouter());
app.use('/api/care', createCareRouter({ aiLimiter }));
app.use('/api/medications', createMedicationsRouter());
app.use('/api/data', createDataRouter());
app.use('/api/companion', createCompanionRouter());
app.use('/api/quiz', createQuizRouter({ aiLimiter }));

// Global error handler (including multer validation errors)
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File is too large. Maximum allowed size is 10 MB.' });
    }
    return res.status(400).json({ error: err.message });
  }
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || 'An unexpected server error occurred.',
  });
});

if (process.argv[1] && process.argv[1].endsWith('server.js')) {
  app.listen(env.PORT, () => {
    console.log(`🚀 SwasthSaathi backend listening on http://localhost:${env.PORT}`);
    if (!isLlmConfigured()) {
      console.warn('⚠️  LLM_API_KEY is not set in backend/.env — AI endpoints will return a configuration notice until set.');
    }
    if (!isSupabaseConfigured()) {
      console.warn('⚠️  SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set in backend/.env — DB/Auth routes require Supabase configuration.');
    }
  });
}

export default app;
