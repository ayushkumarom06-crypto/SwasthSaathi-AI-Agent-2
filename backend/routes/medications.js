import express from 'express';
import { z } from 'zod';
import { isSupabaseConfigured } from '../config/env.js';
import { requireAuth, logAudit } from '../supabase.js';
import {
  getMedications,
  saveMedication,
  scheduleReminder,
  localStore,
} from '../tools/supabaseTools.js';

const CreateMedSchema = z.object({
  name: z.string().min(1).max(120),
  dosage: z.string().max(80).optional().default(''),
  schedule: z.array(z.string()).min(1).default(['Morning']),
  remindAt: z.string().max(20).optional().default('08:00'),
  notes: z.string().max(400).optional().default(''),
});

const ToggleLogSchema = z.object({
  slot: z.string().min(1),
  date: z.string().min(8),
  taken: z.boolean(),
});

export function createMedicationsRouter() {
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
      const data = await getMedications({}, { supabase: req.supabase, userId: req.user.id });
      return res.json(data);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', authGate, async (req, res, next) => {
    try {
      const parsed = CreateMedSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid medication input', details: parsed.error.flatten().fieldErrors });
      }
      const { name, dosage, schedule, remindAt, notes } = parsed.data;
      const ctx = { supabase: req.supabase, userId: req.user.id };
      const saved = await saveMedication({ name, dosage, schedule, notes }, ctx);
      let reminder = null;
      if (remindAt) {
        const remRes = await scheduleReminder({ medicationId: saved.medication.id, remindAt }, ctx);
        reminder = remRes.reminder;
      }
      return res.status(201).json({ medication: saved.medication, reminder });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id/toggle', authGate, async (req, res, next) => {
    try {
      const parsed = ToggleLogSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid taken_log update' });
      }
      const { slot, date, taken } = parsed.data;
      const medId = req.params.id;

      if (req.supabase) {
        const { data: med, error: getErr } = await req.supabase
          .from('medications')
          .select('*')
          .eq('id', medId)
          .eq('user_id', req.user.id)
          .single();
        if (getErr || !med) return res.status(404).json({ error: 'Medication not found' });

        const existing = Array.isArray(med.taken_log) ? med.taken_log : [];
        const filtered = existing.filter((e) => !(e.date === date && e.slot === slot));
        if (taken) filtered.push({ date, slot, takenAt: new Date().toISOString() });

        const { data: updated, error: updErr } = await req.supabase
          .from('medications')
          .update({ taken_log: filtered })
          .eq('id', medId)
          .eq('user_id', req.user.id)
          .select('*')
          .single();
        if (updErr) throw updErr;
        await logAudit(req.user.id, 'medication_dose_logged', { medId, slot, date, taken });
        return res.json({ medication: updated });
      }

      const list = localStore.medications.get(req.user.id) || [];
      const med = list.find((m) => m.id === medId);
      if (!med) return res.status(404).json({ error: 'Medication not found' });
      const filtered = (med.taken_log || []).filter((e) => !(e.date === date && e.slot === slot));
      if (taken) filtered.push({ date, slot, takenAt: new Date().toISOString() });
      med.taken_log = filtered;
      return res.json({ medication: med });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:id', authGate, async (req, res, next) => {
    try {
      const medId = req.params.id;
      if (req.supabase) {
        const { error } = await req.supabase
          .from('medications')
          .delete()
          .eq('id', medId)
          .eq('user_id', req.user.id);
        if (error) throw error;
        await logAudit(req.user.id, 'medication_deleted', { medId });
        return res.json({ deleted: true });
      }
      const list = localStore.medications.get(req.user.id) || [];
      localStore.medications.set(
        req.user.id,
        list.filter((m) => m.id !== medId)
      );
      return res.json({ deleted: true });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
