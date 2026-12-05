import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { logAudit } from '../supabase.js';

// In-memory store used ONLY when Supabase is not configured locally (dev preview mode)
export const localStore = {
  profiles: new Map(),
  medications: new Map(),
  reminders: new Map(),
  healthNotes: new Map(),
  auditLogs: new Map(),
};

function getLocalBucket(map, key) {
  if (!map.has(key)) map.set(key, []);
  return map.get(key);
}

// --- Zod Schemas ---

export const SaveMedicationInputSchema = z.object({
  name: z.string().min(1),
  dosage: z.string().optional().default(''),
  schedule: z.array(z.string()).default(['Morning']),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  notes: z.string().optional().default(''),
});

export const GetMedicationsInputSchema = z.object({});

export const ScheduleReminderInputSchema = z.object({
  medicationId: z.string().min(1),
  remindAt: z.string().min(1),
});

export const GetProfileInputSchema = z.object({});

export const UpdateProfileInputSchema = z.object({
  displayName: z.string().min(1).max(80).optional(),
  preferredLanguage: z.string().max(16).optional(),
  ageRange: z.string().max(32).optional(),
  region: z.string().max(80).optional(),
});

// --- Implementations (Supabase RLS client or local dev store) ---

export async function saveMedication(rawInput, context = {}) {
  const input = SaveMedicationInputSchema.parse(rawInput);
  const { supabase, userId = 'local-demo' } = context;

  if (supabase && context.userId) {
    const { data, error } = await supabase
      .from('medications')
      .insert({
        user_id: context.userId,
        name: input.name,
        dosage: input.dosage,
        schedule: input.schedule,
        start_date: input.startDate || null,
        end_date: input.endDate || null,
        notes: input.notes,
        taken_log: [],
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    await logAudit(context.userId, 'medication_saved', { medicationId: data.id, name: input.name });
    return { saved: true, medication: data };
  }

  const med = {
    id: randomUUID(),
    user_id: userId,
    name: input.name,
    dosage: input.dosage,
    schedule: input.schedule,
    start_date: input.startDate || null,
    end_date: input.endDate || null,
    notes: input.notes,
    taken_log: [],
    created_at: new Date().toISOString(),
  };
  getLocalBucket(localStore.medications, userId).unshift(med);
  return { saved: true, medication: med };
}

export async function getMedications(_rawInput = {}, context = {}) {
  const { supabase, userId = 'local-demo' } = context;

  if (supabase && context.userId) {
    const { data: meds, error } = await supabase
      .from('medications')
      .select('*')
      .eq('user_id', context.userId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);

    const { data: rems } = await supabase
      .from('reminders')
      .select('*')
      .eq('user_id', context.userId);

    return { medications: meds || [], reminders: rems || [] };
  }

  return {
    medications: getLocalBucket(localStore.medications, userId),
    reminders: getLocalBucket(localStore.reminders, userId),
  };
}

export async function scheduleReminder(rawInput, context = {}) {
  const input = ScheduleReminderInputSchema.parse(rawInput);
  const { supabase, userId = 'local-demo' } = context;

  if (supabase && context.userId) {
    const { data, error } = await supabase
      .from('reminders')
      .insert({
        user_id: context.userId,
        medication_id: input.medicationId,
        remind_at: input.remindAt,
        status: 'active',
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    await logAudit(context.userId, 'reminder_scheduled', { reminderId: data.id, remindAt: input.remindAt });
    return { scheduled: true, reminder: data };
  }

  const reminder = {
    id: randomUUID(),
    user_id: userId,
    medication_id: input.medicationId,
    remind_at: input.remindAt,
    status: 'active',
    created_at: new Date().toISOString(),
  };
  getLocalBucket(localStore.reminders, userId).push(reminder);
  return { scheduled: true, reminder };
}

export async function getProfile(_rawInput = {}, context = {}) {
  const { supabase, userId = 'local-demo' } = context;

  if (supabase && context.userId) {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return { profile: data || null };
  }

  return {
    profile: localStore.profiles.get(userId) || {
      user_id: userId,
      display_name: 'Friend',
      preferred_language: 'en',
      age_range: 'adult',
      region: '',
    },
  };
}

export async function updateProfile(rawInput, context = {}) {
  const input = UpdateProfileInputSchema.parse(rawInput);
  const { supabase, userId = 'local-demo' } = context;

  const patch = {};
  if (input.displayName !== undefined) patch.display_name = input.displayName;
  if (input.preferredLanguage !== undefined) patch.preferred_language = input.preferredLanguage;
  if (input.ageRange !== undefined) patch.age_range = input.ageRange;
  if (input.region !== undefined) patch.region = input.region;

  if (supabase && context.userId) {
    const { data, error } = await supabase
      .from('profiles')
      .update(patch)
      .eq('user_id', context.userId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    await logAudit(context.userId, 'profile_updated', patch);
    return { updated: true, profile: data };
  }

  const existing = localStore.profiles.get(userId) || { user_id: userId, display_name: 'Friend' };
  const merged = { ...existing, ...patch };
  localStore.profiles.set(userId, merged);
  return { updated: true, profile: merged };
}
