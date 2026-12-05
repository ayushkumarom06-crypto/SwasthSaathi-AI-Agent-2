import express from 'express';
import { z } from 'zod';
import { isSupabaseConfigured } from '../config/env.js';
import { requireAuth, supabaseAdmin } from '../supabase.js';
import {
  getQuizQuestions,
  submitQuizAnswer,
  getUserQuizOverview,
  getLeaderboard,
  updateLeaderboardOptIn,
} from '../tools/quizTools.js';
import { generateVerifiedQuizQuestion, QUIZ_CATEGORIES } from '../agents/quizMasterAgent.js';

const GenerateQuizSchema = z.object({
  category: z.string().default('Human Body'),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('easy'),
  language: z.string().default('en'),
});

const OptInSchema = z.object({
  optIn: z.boolean(),
  nickname: z.string().max(30).optional().default(''),
  companionId: z.string().optional().default('saathi-owl'),
});

export function createQuizRouter({ aiLimiter }) {
  const router = express.Router();

  const authGate = (req, res, next) => {
    if (isSupabaseConfigured()) {
      return requireAuth(req, res, next);
    }
    req.user = { id: 'local-demo' };
    req.supabase = null;
    return next();
  };

  router.get('/overview', authGate, async (req, res, next) => {
    try {
      const overview = await getUserQuizOverview({ userId: req.user.id });
      return res.json({ categories: QUIZ_CATEGORIES, ...overview });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/questions', authGate, async (req, res, next) => {
    try {
      const data = await getQuizQuestions(
        {
          category: String(req.query.category || 'All'),
          difficulty: String(req.query.difficulty || 'all'),
          count: req.query.count ? Number(req.query.count) : 5,
          dailyChallenge: req.query.daily === 'true',
        },
        { userId: req.user.id }
      );
      return res.json(data);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/answer', authGate, async (req, res, next) => {
    try {
      const result = await submitQuizAnswer(req.body || {}, { userId: req.user.id });
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/generate', aiLimiter, authGate, async (req, res, next) => {
    try {
      const parsed = GenerateQuizSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid quiz generation request' });
      }
      const resGen = await generateVerifiedQuizQuestion(parsed.data);

      // Persist verified AI question to quiz_questions if Supabase is active
      if (resGen.generated && supabaseAdmin) {
        const { data: saved } = await supabaseAdmin
          .from('quiz_questions')
          .insert({
            category: resGen.generated.category,
            difficulty: resGen.generated.difficulty,
            question: resGen.generated.question,
            options: resGen.generated.options,
            correct_index: resGen.generated.correct_index,
            explanation: resGen.generated.explanation,
            source: 'ai_verified',
          })
          .select('*')
          .single();
        if (saved) resGen.generated.id = saved.id;
      }

      return res.json(resGen);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/leaderboard', authGate, async (req, res, next) => {
    try {
      const scope = req.query.scope === 'weekly' ? 'weekly' : 'all_time';
      const board = await getLeaderboard({ scope, userId: req.user.id });
      return res.json(board);
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/leaderboard-opt-in', authGate, async (req, res, next) => {
    try {
      const parsed = OptInSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid opt-in payload' });
      }
      const out = await updateLeaderboardOptIn({
        ...parsed.data,
        userId: req.user.id,
        supabase: req.supabase,
      });
      return res.json(out);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
