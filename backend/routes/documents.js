import express from 'express';
import { isSupabaseConfigured } from '../config/env.js';
import { requireAuth, supabaseAdmin } from '../supabase.js';

export function createDocumentsRouter() {
  const router = express.Router();

  const authGate = (req, res, next) => {
    if (isSupabaseConfigured()) {
      return requireAuth(req, res, next);
    }
    req.user = null;
    req.supabase = null;
    return next();
  };

  router.get('/', authGate, async (req, res, next) => {
    try {
      if (!req.supabase || !req.user) {
        return res.json({ documents: [] });
      }

      const { data: docs, error } = await req.supabase
        .from('documents')
        .select('id, storage_path, doc_type, extracted_json, created_at')
        .eq('user_id', req.user.id)
        .order('created_at', { ascending: false })
        .limit(30);

      if (error) throw error;

      const withUrls = await Promise.all(
        (docs || []).map(async (d) => {
          let signedUrl = null;
          if (supabaseAdmin && d.storage_path) {
            const { data: urlData } = await supabaseAdmin.storage
              .from('medical-documents')
              .createSignedUrl(d.storage_path, 3600);
            signedUrl = urlData?.signedUrl || null;
          }
          return { ...d, signedUrl };
        })
      );

      return res.json({ documents: withUrls });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
