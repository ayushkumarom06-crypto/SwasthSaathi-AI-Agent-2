import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Pill, Plus, CheckCircle2, Trash2, Printer, Users, Clock } from 'lucide-react';
import {
  fetchMedications,
  createMedication,
  toggleMedicationTaken,
  deleteMedication,
} from '../lib/api.js';
import { useApp } from '../context/AppContext.jsx';
import { EmptyState, SkeletonCard } from '../components/ui/Primitives.jsx';

const TIME_SLOTS = ['Morning', 'Afternoon', 'Evening', 'Night'];

export function MedicineTrackerPage() {
  const { addToast } = useApp();
  const [medications, setMedications] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [caregiverView, setCaregiverView] = useState(false);

  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [selectedSlots, setSelectedSlots] = useState(['Morning']);
  const [remindAt, setRemindAt] = useState('08:00');
  const [notes, setNotes] = useState('');

  const todayStr = new Date().toISOString().slice(0, 10);

  const loadMeds = async () => {
    setLoading(true);
    try {
      const data = await fetchMedications();
      setMedications(data.medications || []);
      setReminders(data.reminders || []);
    } catch (err) {
      addToast(err.message || 'Could not load medications', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMeds();
  }, []);

  const toggleSlotChoice = (slot) => {
    setSelectedSlots((prev) =>
      prev.includes(slot) ? (prev.length > 1 ? prev.filter((s) => s !== slot) : prev) : [...prev, slot]
    );
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await createMedication({
        name: name.trim(),
        dosage: dosage.trim(),
        schedule: selectedSlots,
        remindAt,
        notes: notes.trim(),
      });
      setName('');
      setDosage('');
      setNotes('');
      addToast('Medicine reminder added!', 'success');
      await loadMeds();
    } catch (err) {
      addToast(err.message || 'Failed to add medication', 'error');
    }
  };

  const handleToggleDose = async (med, slot) => {
    const isTaken = (med.taken_log || []).some((e) => e.date === todayStr && e.slot === slot);
    try {
      const res = await toggleMedicationTaken(med.id, {
        slot,
        date: todayStr,
        taken: !isTaken,
      });
      setMedications((prev) => prev.map((m) => (m.id === med.id ? res.medication : m)));
    } catch (err) {
      addToast(err.message || 'Failed to update dose status', 'error');
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteMedication(id);
      setMedications((prev) => prev.filter((m) => m.id !== id));
      addToast('Medication removed', 'info');
    } catch (err) {
      addToast(err.message || 'Delete failed', 'error');
    }
  };

  // Compute today's adherence
  const totalDosesToday = medications.reduce((sum, m) => sum + (m.schedule?.length || 0), 0);
  const takenDosesToday = medications.reduce((sum, m) => {
    const takenSlots = new Set(
      (m.taken_log || []).filter((e) => e.date === todayStr).map((e) => e.slot)
    );
    return sum + (m.schedule || []).filter((s) => takenSlots.has(s)).length;
  }, 0);
  const adherencePct = totalDosesToday > 0 ? Math.round((takenDosesToday / totalDosesToday) * 100) : 0;

  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = ringCircumference * (1 - adherencePct / 100);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold heading-gradient">
            Medicine Tracker & Reminders
          </h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            Track your prescribed schedule as written by your doctor. SwasthSaathi never changes doses.
          </p>
        </div>

        <div className="flex items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => setCaregiverView((v) => !v)}
            className={`px-3.5 py-2 rounded-2xl text-xs font-bold flex items-center gap-1.5 border transition ${
              caregiverView
                ? 'bg-secondary text-white border-secondary'
                : 'border-[var(--color-border)] bg-[var(--color-surface)]'
            }`}
          >
            <Users className="w-4 h-4" />
            {caregiverView ? 'Caregiver View: ON' : 'Caregiver View'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-bold flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" /> Print
          </button>
        </div>
      </div>

      {/* Adherence Progress Ring + Add Form */}
      <div className="grid md:grid-cols-3 gap-4">
        <div className="glass-card p-5 flex items-center gap-4">
          <svg className="w-24 h-24 shrink-0 -rotate-90" viewBox="0 0 96 96">
            <circle
              cx="48"
              cy="48"
              r={ringRadius}
              stroke="currentColor"
              className="text-purple-200/60 dark:text-purple-900/50"
              strokeWidth="9"
              fill="none"
            />
            <motion.circle
              cx="48"
              cy="48"
              r={ringRadius}
              stroke="#14B8A6"
              strokeWidth="9"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={ringCircumference}
              initial={{ strokeDashoffset: ringCircumference }}
              animate={{ strokeDashoffset }}
              transition={{ duration: 0.6 }}
            />
          </svg>
          <div>
            <div className="text-2xl font-extrabold text-secondary">{adherencePct}%</div>
            <div className="font-bold text-sm">Today&apos;s Adherence</div>
            <div className="text-xs text-[var(--color-text-muted)]">
              {takenDosesToday} of {totalDosesToday} scheduled doses marked
            </div>
          </div>
        </div>

        <form onSubmit={handleAdd} className="glass-card p-5 md:col-span-2 space-y-3 no-print">
          <div className="grid sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Medicine name (as prescribed)"
              className="px-3.5 py-2 rounded-xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-sm"
            />
            <input
              type="text"
              value={dosage}
              onChange={(e) => setDosage(e.target.value)}
              placeholder="Printed strength (e.g. 500mg)"
              className="px-3.5 py-2 rounded-xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-sm"
            />
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-primary shrink-0" />
              <input
                type="time"
                value={remindAt}
                onChange={(e) => setRemindAt(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-sm"
                aria-label="Reminder time"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {TIME_SLOTS.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => toggleSlotChoice(slot)}
                  className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                    selectedSlots.includes(slot)
                      ? 'bg-primary text-white border-primary'
                      : 'border-[var(--color-border)]'
                  }`}
                >
                  {slot}
                </button>
              ))}
            </div>

            <button
              type="submit"
              className="px-4 py-2 btn-primary-gradient font-bold text-xs flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Add Medicine
            </button>
          </div>
        </form>
      </div>

      {/* Caregiver Summary Banner */}
      {caregiverView && (
        <div className="glass-card p-5 border-2 border-secondary/50 bg-teal-50/60 dark:bg-teal-950/30 space-y-2">
          <h3 className="font-extrabold text-base text-secondary">Caregiver Daily Summary ({todayStr})</h3>
          <p className="text-sm font-semibold">
            {medications.length === 0
              ? 'No medications listed yet.'
              : `${takenDosesToday} of ${totalDosesToday} doses completed today (${adherencePct}% adherence).`}
          </p>
        </div>
      )}

      {/* Medications List */}
      {loading ? (
        <SkeletonCard lines={3} />
      ) : medications.length === 0 ? (
        <EmptyState
          icon={Pill}
          title="No medicines tracked yet"
          description="Add medicines from your doctor's prescription above to track daily doses and reminders."
        />
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {medications.map((med) => {
            const medReminder = reminders.find((r) => r.medication_id === med.id);
            const takenToday = new Set(
              (med.taken_log || []).filter((e) => e.date === todayStr).map((e) => e.slot)
            );
            return (
              <div key={med.id} className="glass-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className={`font-extrabold ${caregiverView ? 'text-xl' : 'text-base'}`}>
                      {med.name} {med.dosage && <span className="text-primary">({med.dosage})</span>}
                    </h3>
                    {medReminder && (
                      <p className="text-xs font-bold text-[var(--color-text-muted)]">
                        Reminder: {medReminder.remind_at}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(med.id)}
                    className="no-print p-1.5 rounded-xl text-rose-500 hover:bg-rose-500/10"
                    aria-label={`Delete ${med.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(med.schedule || []).map((slot) => {
                    const done = takenToday.has(slot);
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => handleToggleDose(med, slot)}
                        className={`px-3.5 py-2 rounded-2xl text-xs font-extrabold flex items-center gap-1.5 border transition ${
                          done
                            ? 'bg-emerald-500 text-white border-emerald-500'
                            : 'border-[var(--color-border)] bg-white/70 dark:bg-black/20 hover:border-emerald-400'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {slot}: {done ? 'Taken' : 'Mark Taken'}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
