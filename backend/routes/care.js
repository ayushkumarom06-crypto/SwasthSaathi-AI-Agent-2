import express from 'express';
import { z } from 'zod';
import { isSupabaseConfigured } from '../config/env.js';
import { requireAuth } from '../supabase.js';
import { listAllSchemes, listAllFirstAidTopics, searchHealthSchemes, getFirstAid } from '../tools/kbTools.js';
import { runChatPipeline } from '../agents/pipeline.js';

const NavigateSchema = z.object({
  need: z.string().min(2).max(2000),
  ageRange: z.string().optional().default('adult'),
  region: z.string().optional().default(''),
  language: z.string().optional().default('en'),
});

export function createCareRouter({ aiLimiter }) {
  const router = express.Router();

  const authGate = (req, res, next) => {
    if (isSupabaseConfigured()) {
      return requireAuth(req, res, next);
    }
    req.user = null;
    req.supabase = null;
    return next();
  };

  router.get('/schemes', (req, res) => {
    const need = String(req.query.need || '');
    const ageRange = String(req.query.ageRange || 'adult');
    const region = String(req.query.region || '');
    if (!need && !region && req.query.all === 'true') {
      return res.json({ schemes: listAllSchemes() });
    }
    if (!need && !region) {
      return res.json({ schemes: listAllSchemes() });
    }
    const result = searchHealthSchemes({ need, ageRange, region });
    return res.json({ schemes: result.schemes, message: result.message });
  });

  router.get('/first-aid', (req, res) => {
    const topic = String(req.query.topic || '').trim();
    if (!topic) {
      return res.json({ topics: listAllFirstAidTopics() });
    }
    return res.json({ guide: getFirstAid({ topic }) });
  });

  router.post('/navigate', aiLimiter, authGate, async (req, res, next) => {
    try {
      const parsed = NavigateSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ error: 'Please describe your health need or question.' });
      }
      const { need, ageRange, region, language } = parsed.data;
      const result = await runChatPipeline({
        userId: req.user?.id || null,
        message: `Which doctor or facility should I visit and what health schemes apply? Need: ${need}. Age group: ${ageRange}. Region: ${region}`,
        language,
        profile: { age_range: ageRange, region, preferred_language: language },
      });
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
