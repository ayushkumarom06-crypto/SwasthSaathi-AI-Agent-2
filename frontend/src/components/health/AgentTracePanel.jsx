import React, { useState } from 'react';
import {
  ShieldAlert,
  GitBranch,
  FileSearch,
  BookOpenCheck,
  CheckCheck,
  Compass,
  Smile,
  Brain,
  ChevronDown,
  ChevronUp,
  Wrench,
  Clock,
} from 'lucide-react';

const AGENT_META = {
  safety_triage: { label: 'Safety Triage', color: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-400/40', Icon: ShieldAlert },
  orchestrator: { label: 'Orchestrator', color: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-400/40', Icon: GitBranch },
  intake: { label: 'Intake Agent', color: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-400/40', Icon: FileSearch },
  explainer: { label: 'Explainer Agent', color: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-400/40', Icon: BookOpenCheck },
  care_navigator: { label: 'Care Navigator', color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-400/40', Icon: Compass },
  reviewer: { label: 'Reviewer Agent', color: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-400/40', Icon: CheckCheck },
  companion: { label: 'Companion', color: 'bg-pink-500/15 text-pink-700 dark:text-pink-300 border-pink-400/40', Icon: Smile },
  quiz_master: { label: 'Quiz Master', color: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-400/40', Icon: Brain },
};

export function AgentTracePanel({ trace = [] }) {
  const [open, setOpen] = useState(false);

  if (!trace || trace.length === 0) return null;

  const totalToolCalls = trace.reduce((acc, run) => acc + (run.toolCalls?.length || 0), 0);
  const totalMs = trace.reduce((acc, run) => acc + (run.duration_ms || 0), 0);

  return (
    <div className="glass-card p-4 no-print">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-2 text-left"
        aria-expanded={open}
      >
        <div className="flex items-center gap-2.5">
          <GitBranch className="w-4 h-4 text-primary" />
          <span className="font-bold text-sm">
            Multi-Agent Trace ({trace.length} agent turns · {totalToolCalls} tool calls · {totalMs} ms)
          </span>
        </div>
        {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>

      {open && (
        <div className="mt-4 space-y-3 border-t border-[var(--color-border)] pt-4">
          {trace.map((run, idx) => {
            const meta = AGENT_META[run.agent] || {
              label: run.agent,
              color: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-400/40',
              Icon: GitBranch,
            };
            const Icon = meta.Icon;

            return (
              <div key={run.id || idx} className={`rounded-2xl border p-3.5 space-y-2 ${meta.color}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-extrabold text-sm">
                    <Icon className="w-4 h-4" />
                    <span>{meta.label}</span>
                    <span className="text-[11px] uppercase px-2 py-0.5 rounded-full bg-white/60 dark:bg-black/30">
                      {run.status}
                    </span>
                  </div>
                  <span className="text-xs font-bold flex items-center gap-1 opacity-80">
                    <Clock className="w-3.5 h-3.5" /> {run.duration_ms} ms
                  </span>
                </div>

                {run.input_summary && (
                  <p className="text-xs opacity-90">
                    <strong>Input:</strong> {run.input_summary}
                  </p>
                )}

                {run.toolCalls && run.toolCalls.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-xs font-extrabold flex items-center gap-1">
                      <Wrench className="w-3.5 h-3.5" /> Tool Calls:
                    </div>
                    {run.toolCalls.map((tc, tIdx) => (
                      <div
                        key={tIdx}
                        className="rounded-xl bg-white/75 dark:bg-black/35 p-2.5 text-xs space-y-1 text-[var(--color-text)]"
                      >
                        <div className="flex items-center justify-between font-bold">
                          <span>{tc.tool_name}</span>
                          <span className="text-[11px] text-[var(--color-text-muted)]">
                            {tc.status} · {tc.duration_ms} ms
                          </span>
                        </div>
                        <div className="font-mono text-[11px] break-all opacity-80">
                          in: {JSON.stringify(tc.input)}
                        </div>
                        <div className="font-mono text-[11px] break-all opacity-80">
                          out: {JSON.stringify(tc.output).slice(0, 220)}
                          {JSON.stringify(tc.output).length > 220 ? '…' : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
