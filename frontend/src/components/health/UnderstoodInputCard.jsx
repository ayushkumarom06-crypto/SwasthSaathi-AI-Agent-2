import React, { useState } from 'react';
import { CheckCircle2, Plus, Trash2, Edit3 } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { getText } from '../../lib/i18n.js';

export function UnderstoodInputCard({ intake, onConfirm, onCancel, loading }) {
  const { language } = useApp();
  const [draft, setDraft] = useState(() => ({
    ...intake,
    testResults: intake?.testResults || [],
    medicines: intake?.medicines || [],
    symptoms: intake?.symptoms || [],
  }));

  const updateTest = (idx, field, value) => {
    setDraft((prev) => ({
      ...prev,
      testResults: prev.testResults.map((t, i) => (i === idx ? { ...t, [field]: value } : t)),
    }));
  };

  const addTest = () => {
    setDraft((prev) => ({
      ...prev,
      documentType: prev.documentType === 'voice_or_text' ? 'lab_report' : prev.documentType,
      testResults: [...prev.testResults, { testName: '', value: '', unit: '', referencePrinted: '' }],
    }));
  };

  const removeTest = (idx) => {
    setDraft((prev) => ({
      ...prev,
      testResults: prev.testResults.filter((_, i) => i !== idx),
    }));
  };

  const updateMedicine = (idx, field, value) => {
    setDraft((prev) => ({
      ...prev,
      medicines: prev.medicines.map((m, i) => (i === idx ? { ...m, [field]: value } : m)),
    }));
  };

  const addMedicine = () => {
    setDraft((prev) => ({
      ...prev,
      documentType: prev.documentType === 'voice_or_text' ? 'prescription' : prev.documentType,
      medicines: [
        ...prev.medicines,
        { name: '', dosagePrinted: '', frequencyPrinted: '', durationPrinted: '', instructionsPrinted: '' },
      ],
    }));
  };

  const removeMedicine = (idx) => {
    setDraft((prev) => ({
      ...prev,
      medicines: prev.medicines.filter((_, i) => i !== idx),
    }));
  };

  return (
    <div className="glass-card p-5 md:p-6 border-2 border-primary/35 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-primary/15 text-primary flex items-center justify-center">
            <Edit3 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-extrabold">{getText(language, 'understoodTitle')}</h3>
            <p className="text-xs text-[var(--color-text-muted)]">
              Check and edit any numbers or medicine names before I explain them.
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-teal-500/15 text-teal-700 dark:text-teal-300">
          {draft.documentType?.replace('_', ' ')} · {draft.language?.toUpperCase()}
        </span>
      </div>

      {/* Summary */}
      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
          Summary
        </label>
        <textarea
          rows={2}
          value={draft.summary || ''}
          onChange={(e) => setDraft((p) => ({ ...p, summary: e.target.value }))}
          className="w-full px-3.5 py-2.5 rounded-2xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
        />
      </div>

      {/* Extracted Lab Test Values */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold">Lab Tests / Vitals ({draft.testResults.length})</span>
          <button
            type="button"
            onClick={addTest}
            className="text-xs font-bold text-primary flex items-center gap-1 hover:underline"
          >
            <Plus className="w-3.5 h-3.5" /> Add Test Value
          </button>
        </div>

        {draft.testResults.map((t, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-2 items-center">
            <input
              type="text"
              placeholder="Test (e.g. Hemoglobin)"
              value={t.testName}
              onChange={(e) => updateTest(idx, 'testName', e.target.value)}
              className="col-span-5 px-3 py-2 rounded-xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-sm"
            />
            <input
              type="text"
              placeholder="Value"
              value={t.value}
              onChange={(e) => updateTest(idx, 'value', e.target.value)}
              className="col-span-3 px-3 py-2 rounded-xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-sm"
            />
            <input
              type="text"
              placeholder="Unit"
              value={t.unit}
              onChange={(e) => updateTest(idx, 'unit', e.target.value)}
              className="col-span-3 px-3 py-2 rounded-xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-sm"
            />
            <button
              type="button"
              onClick={() => removeTest(idx)}
              className="col-span-1 p-2 text-rose-500 hover:bg-rose-500/10 rounded-xl flex justify-center"
              aria-label="Remove test"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Extracted Medicines */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold">Medicines ({draft.medicines.length})</span>
          <button
            type="button"
            onClick={addMedicine}
            className="text-xs font-bold text-secondary flex items-center gap-1 hover:underline"
          >
            <Plus className="w-3.5 h-3.5" /> Add Medicine
          </button>
        </div>

        {draft.medicines.map((m, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-2 items-center">
            <input
              type="text"
              placeholder="Medicine name"
              value={m.name}
              onChange={(e) => updateMedicine(idx, 'name', e.target.value)}
              className="col-span-5 px-3 py-2 rounded-xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-sm"
            />
            <input
              type="text"
              placeholder="Printed strength (e.g. 500mg)"
              value={m.dosagePrinted}
              onChange={(e) => updateMedicine(idx, 'dosagePrinted', e.target.value)}
              className="col-span-3 px-3 py-2 rounded-xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-sm"
            />
            <input
              type="text"
              placeholder="Printed timing"
              value={m.frequencyPrinted}
              onChange={(e) => updateMedicine(idx, 'frequencyPrinted', e.target.value)}
              className="col-span-3 px-3 py-2 rounded-xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-sm"
            />
            <button
              type="button"
              onClick={() => removeMedicine(idx)}
              className="col-span-1 p-2 text-rose-500 hover:bg-rose-500/10 rounded-xl flex justify-center"
              aria-label="Remove medicine"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="px-4 py-2.5 rounded-2xl border border-[var(--color-border)] text-sm font-bold"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() =>
            onConfirm({
              ...draft,
              testResults: draft.testResults.filter((t) => t.testName.trim() && t.value.trim()),
              medicines: draft.medicines.filter((m) => m.name.trim()),
            })
          }
          disabled={loading}
          className="px-5 py-2.5 btn-primary-gradient font-bold text-sm flex items-center gap-2 disabled:opacity-60"
        >
          <CheckCircle2 className="w-4 h-4" />
          {loading ? 'Explaining...' : getText(language, 'confirmExplain')}
        </button>
      </div>
    </div>
  );
}
