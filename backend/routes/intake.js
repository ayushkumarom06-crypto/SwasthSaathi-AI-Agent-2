import express from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { isSupabaseConfigured } from '../config/env.js';
import { requireAuth, supabaseAdmin, logAudit } from '../supabase.js';
import { runIntakePipeline } from '../agents/pipeline.js';

const IntakeBodySchema = z.object({
  text: z.string().max(12000).optional().default(''),
  language: z.string().max(16).optional().default('en'),
  conversationId: z.string().uuid().optional(),
});

export function createIntakeRouter({ aiLimiter, uploadMiddleware }) {
  const router = express.Router();

  const authGate = (req, res, next) => {
    if (isSupabaseConfigured()) {
      return requireAuth(req, res, next);
    }
    req.user = null;
    req.supabase = null;
    return next();
  };

  router.post(
    '/',
    aiLimiter,
    authGate,
    uploadMiddleware.single('file'),
    async (req, res, next) => {
      try {
        const parsed = IntakeBodySchema.safeParse(req.body || {});
        if (!parsed.success) {
          return res.status(400).json({
            error: 'Invalid intake request',
            details: parsed.error.flatten().fieldErrors,
          });
        }

        const { text, language } = parsed.data;
        const file = req.file || null;

        if (!text.trim() && !file) {
          return res.status(400).json({
            error: 'Please speak, type a message, or upload a report/prescription photo or PDF.',
          });
        }

        const userId = req.user?.id || null;
        let conversationId = parsed.data.conversationId || null;
        let profile = null;

        // Ensure conversation exists when Supabase is active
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
                title: file ? `Upload: ${file.originalname}` : (text.slice(0, 48) || 'Health Intake'),
              })
              .select('id')
              .single();
            conversationId = conv?.id || null;
          }
        }

        const result = await runIntakePipeline({
          userId,
          conversationId,
          text,
          file,
          language: language || profile?.preferred_language || 'en',
          profile,
        });

        let documentId = null;
        if (req.supabase && supabaseAdmin && userId && file && !result.isEmergency) {
          const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
          const storagePath = `${userId}/${randomUUID()}-${safeName}`;
          const { error: uploadErr } = await supabaseAdmin.storage
            .from('medical-documents')
            .upload(storagePath, file.buffer, {
              contentType: file.mimetype,
              upsert: false,
            });

          if (!uploadErr) {
            const { data: docRow } = await req.supabase
              .from('documents')
              .insert({
                user_id: userId,
                storage_path: storagePath,
                doc_type: result.understood?.documentType || 'other',
                extracted_json: result.understood || {},
              })
              .select('id')
              .single();
            documentId = docRow?.id || null;
            await logAudit(userId, 'document_uploaded', {
              documentId,
              docType: result.understood?.documentType || 'other',
            });
          }
        }

        return res.json({
          conversationId,
          documentId,
          ...result,
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}
