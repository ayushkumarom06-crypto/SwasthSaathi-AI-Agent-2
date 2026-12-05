import express from 'express';
import { z } from 'zod';
import { isSupabaseConfigured } from '../config/env.js';
import { requireAuth, logAudit } from '../supabase.js';
import { runChatPipeline } from '../agents/pipeline.js';
import { IntakeOutputSchema } from '../agents/intakeAgent.js';

const ChatRequestSchema = z.object({
  message: z.string().max(8000).optional().default(''),
  conversationId: z.string().uuid().optional().nullable(),
  language: z.string().max(16).optional().default('en'),
  confirmedIntake: IntakeOutputSchema.optional().nullable(),
});

export function createChatRouter({ aiLimiter }) {
  const router = express.Router();

  const authGate = (req, res, next) => {
    if (isSupabaseConfigured()) {
      return requireAuth(req, res, next);
    }
    req.user = null;
    req.supabase = null;
    return next();
  };

  router.post('/', aiLimiter, authGate, async (req, res, next) => {
    try {
      const parsed = ChatRequestSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Invalid chat request',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const { message, language, confirmedIntake } = parsed.data;
      let conversationId = parsed.data.conversationId || null;

      if (!message.trim() && !confirmedIntake) {
        return res.status(400).json({ error: 'Please provide a message or confirmed intake data.' });
      }

      const userId = req.user?.id || null;
      let profile = null;

      if (req.supabase && userId) {
        const { data: prof } = await req.supabase
          .from('profiles')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle();
        profile = prof || null;

        if (!conversationId) {
          const { data: conv } = await req.supabase
            .from('conversations')
            .insert({
              user_id: userId,
              title: (message || confirmedIntake?.summary || 'Health Guidance').slice(0, 60),
            })
            .select('id')
            .single();
          conversationId = conv?.id || null;
        }

        if (conversationId) {
          await req.supabase.from('messages').insert({
            conversation_id: conversationId,
            role: 'user',
            agent: null,
            content: message || confirmedIntake?.summary || 'Confirmed uploaded document',
            metadata: confirmedIntake ? { confirmedIntake } : {},
          });
        }
      }

      const result = await runChatPipeline({
        userId,
        conversationId,
        message,
        confirmedIntake: confirmedIntake || null,
        language: language || profile?.preferred_language || 'en',
        profile,
      });

      if (req.supabase && conversationId) {
        await req.supabase.from('messages').insert({
          conversation_id: conversationId,
          role: 'assistant',
          agent: result.isEmergency ? 'safety_triage' : 'explainer',
          content: result.reply,
          metadata: {
            intent: result.intent,
            isEmergency: result.isEmergency,
            valueCards: result.valueCards,
            medicineCards: result.medicineCards,
            questionsForDoctor: result.questionsForDoctor,
          },
        });
        await logAudit(userId, 'chat_guidance_generated', {
          conversationId,
          intent: result.intent,
          isEmergency: result.isEmergency,
        });
      }

      return res.json({
        conversationId,
        ...result,
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
