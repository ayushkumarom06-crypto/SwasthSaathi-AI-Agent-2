import express from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { isSupabaseConfigured } from '../config/env.js';
import { requireAuth, supabaseAdmin, logAudit } from '../supabase.js';
import { localStore } from '../tools/supabaseTools.js';

const CreateNoteSchema = z.object({
  kind: z.string().min(1).max(40).default('general'),
  content: z.string().min(1).max(2000),
  consentConfirmed: z.literal(true, {
    errorMap: () => ({ message: 'Explicit user consent is required before saving a health note.' }),
  }),
});

const UpdateNoteSchema = z.object({
  kind: z.string().min(1).max(40).optional(),
  content: z.string().min(1).max(2000),
});

export function createDataRouter() {
  const router = express.Router();

  const authGate = (req, res, next) => {
    if (isSupabaseConfigured()) {
      return requireAuth(req, res, next);
    }
    req.user = { id: 'local-demo' };
    req.supabase = null;
    return next();
  };

  router.get('/', authGate, async (req, res, next) => {
    try {
      if (req.supabase) {
        const [{ data: notes }, { data: docs }, { data: logs }] = await Promise.all([
          req.supabase.from('health_notes').select('*').eq('user_id', req.user.id).order('created_at', { ascending: false }),
          req.supabase.from('documents').select('id, doc_type, storage_path, created_at').eq('user_id', req.user.id).order('created_at', { ascending: false }),
          req.supabase.from('audit_log').select('*').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(25),
        ]);
        return res.json({
          healthNotes: notes || [],
          documents: docs || [],
          auditLog: logs || [],
        });
      }

      return res.json({
        healthNotes: localStore.healthNotes.get(req.user.id) || [],
        documents: [],
        auditLog: localStore.auditLogs.get(req.user.id) || [],
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/notes', authGate, async (req, res, next) => {
    try {
      const parsed = CreateNoteSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid health note' });
      }
      const { kind, content } = parsed.data;

      if (req.supabase) {
        const { data, error } = await req.supabase
          .from('health_notes')
          .insert({ user_id: req.user.id, kind, content })
          .select('*')
          .single();
        if (error) throw error;
        await logAudit(req.user.id, 'health_note_saved', { noteId: data.id, kind });
        return res.status(201).json({ note: data });
      }

      const note = {
        id: randomUUID(),
        user_id: req.user.id,
        kind,
        content,
        created_at: new Date().toISOString(),
      };
      const existing = localStore.healthNotes.get(req.user.id) || [];
      existing.unshift(note);
      localStore.healthNotes.set(req.user.id, existing);

      const logs = localStore.auditLogs.get(req.user.id) || [];
      logs.unshift({ id: randomUUID(), action: 'health_note_saved', detail: { kind }, created_at: new Date().toISOString() });
      localStore.auditLogs.set(req.user.id, logs);

      return res.status(201).json({ note });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/notes/:id', authGate, async (req, res, next) => {
    try {
      const parsed = UpdateNoteSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid note content' });
      }
      const noteId = req.params.id;
      const patch = { content: parsed.data.content, ...(parsed.data.kind ? { kind: parsed.data.kind } : {}) };

      if (req.supabase) {
        const { data, error } = await req.supabase
          .from('health_notes')
          .update(patch)
          .eq('id', noteId)
          .eq('user_id', req.user.id)
          .select('*')
          .single();
        if (error) throw error;
        await logAudit(req.user.id, 'health_note_updated', { noteId });
        return res.json({ note: data });
      }

      const list = localStore.healthNotes.get(req.user.id) || [];
      const found = list.find((n) => n.id === noteId);
      if (!found) return res.status(404).json({ error: 'Health note not found' });
      Object.assign(found, patch);
      return res.json({ note: found });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/notes/:id', authGate, async (req, res, next) => {
    try {
      const noteId = req.params.id;
      if (req.supabase) {
        const { error } = await req.supabase
          .from('health_notes')
          .delete()
          .eq('id', noteId)
          .eq('user_id', req.user.id);
        if (error) throw error;
        await logAudit(req.user.id, 'health_note_deleted', { noteId });
        return res.json({ deleted: true });
      }
      const list = localStore.healthNotes.get(req.user.id) || [];
      localStore.healthNotes.set(req.user.id, list.filter((n) => n.id !== noteId));
      return res.json({ deleted: true });
    } catch (err) {
      return next(err);
    }
  });

  // Complete Data Wipe ("Delete all my data")
  router.delete('/all', authGate, async (req, res, next) => {
    try {
      if (req.supabase && supabaseAdmin) {
        // 1. Delete all stored files inside user's medical-documents folder
        const { data: docs } = await req.supabase
          .from('documents')
          .select('storage_path')
          .eq('user_id', req.user.id);
        const paths = (docs || []).map((d) => d.storage_path).filter(Boolean);
        if (paths.length > 0) {
          await supabaseAdmin.storage.from('medical-documents').remove(paths);
        }

        // 2. Execute delete_all_user_data RPC
        const { error: rpcErr } = await supabaseAdmin.rpc('delete_all_user_data', {
          target_user_id: req.user.id,
        });
        if (rpcErr) throw rpcErr;

        return res.json({ wiped: true, message: 'All your health notes, documents, reminders, and history have been deleted.' });
      }

      localStore.medications.delete(req.user.id);
      localStore.reminders.delete(req.user.id);
      localStore.healthNotes.delete(req.user.id);
      localStore.auditLogs.delete(req.user.id);
      localStore.profiles.delete(req.user.id);

      return res.json({ wiped: true, message: 'All local session data has been deleted.' });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
