import React from 'react';
import { CheckCircle2, AlertTriangle, AlertCircle, HelpCircle, Printer, Pill } from 'lucide-react';

const STATUS_STYLES = {
  in_range: {
    label: 'In Range',
    Icon: CheckCircle2,
    border: 'border-emerald-400/60 bg-emerald-50/70 dark:bg-emerald-950/30',
    badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
  },
  borderline: {
    label: 'Borderline',
    Icon: AlertTriangle,
    border: 'border-amber-400/70 bg-amber-50/70 dark:bg-amber-950/30',
    badge: 'bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200',
  },
  outside_range: {
    label: 'Outside Range',
    Icon: AlertCircle,
    border: 'border-rose-400/70 bg-rose-50/70 dark:bg-rose-950/30',
    badge: 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200',
  },
  unknown: {
    label: 'Check Lab Range',
    Icon: HelpCircle,
    border: 'border-slate-300/60 bg-slate-50/70 dark:bg-slate-900/40',
    badge: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  },
};

export function ReportValueCard({ card }) {
  const style = STATUS_STYLES[card.status] || STATUS_STYLES.unknown;
  const Icon = style.Icon;

  return (
    <div className={`rounded-[22px] border-2 p-4 space-y-2.5 ${style.border}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="font-bold text-base">{card.testName}</h4>
          <p className="text-xl font-extrabold mt-0.5">
            {card.observedValue} <span className="text-sm font-semibold">{card.unit}</span>
          </p>
        </div>
        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold ${style.badge}`}>
          <Icon className="w-3.5 h-3.5" aria-hidden="true" />
          {style.label}
        </span>
      </div>

      {card.referenceRangeText && (
        <p className="text-xs font-bold text-[var(--color-text-muted)]">
          Typical Reference: {card.referenceRangeText}
        </p>
      )}
      <p className="text-sm font-semibold">{card.plainMeaning}</p>
      <p className="text-sm text-[var(--color-text-muted)]">{card.note}</p>
      <p className="text-[11px] font-bold text-[var(--color-text-muted)] opacity-80">
        Source: {card.kbCitation}
      </p>
    </div>
  );
}

export function PrescriptionSchedule({ medicineCards }) {
  if (!medicineCards || medicineCards.length === 0) return null;

  return (
    <div className="glass-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Pill className="w-5 h-5 text-secondary" />
          <h4 className="text-lg font-extrabold">Medicine Guide & Schedule</h4>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="no-print px-3.5 py-1.5 rounded-2xl border border-[var(--color-border)] text-xs font-bold flex items-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/10"
        >
          <Printer className="w-3.5 h-3.5" /> Print Schedule
        </button>
      </div>

      <div className="grid md:grid-cols-2 gap-3">
        {medicineCards.map((med, i) => (
          <div
            key={i}
            className="rounded-2xl border border-[var(--color-border)] bg-white/60 dark:bg-black/20 p-4 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <h5 className="font-extrabold text-base text-primary">{med.name}</h5>
              {med.printedSchedule && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-500/15 text-teal-700 dark:text-teal-300">
                  {med.printedSchedule}
                </span>
              )}
            </div>
            <p className="text-sm font-semibold">{med.purpose}</p>
            <p className="text-xs text-[var(--color-text-muted)]">
              <strong>Precautions:</strong> {med.generalPrecautions}
            </p>
            <p className="text-xs font-bold text-amber-700 dark:text-amber-300">
              {med.askDoctorOrPharmacist}
            </p>
            <p className="text-[11px] text-[var(--color-text-muted)] opacity-75">
              Source: {med.kbCitation}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
