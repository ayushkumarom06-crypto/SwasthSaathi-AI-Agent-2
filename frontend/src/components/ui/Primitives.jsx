import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, CheckCircle2, AlertTriangle, Info } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';

export function ToastContainer() {
  const { toasts, dismissToast } = useApp();

  return (
    <div className="fixed bottom-20 md:bottom-6 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      <AnimatePresence>
        {toasts.map((t) => {
          const Icon =
            t.type === 'success' ? CheckCircle2 : t.type === 'warning' || t.type === 'error' ? AlertTriangle : Info;
          const border =
            t.type === 'success'
              ? 'border-emerald-400/50'
              : t.type === 'error'
              ? 'border-rose-400/60'
              : t.type === 'warning'
              ? 'border-amber-400/60'
              : 'border-violet-400/40';

          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              className={`pointer-events-auto glass-card px-4 py-3 flex items-start gap-3 border ${border}`}
              role="status"
            >
              <Icon className="w-5 h-5 shrink-0 mt-0.5 text-primary" />
              <p className="text-sm font-semibold flex-1">{t.message}</p>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

export function SkeletonCard({ lines = 3 }) {
  return (
    <div className="glass-card p-5 animate-pulse space-y-3">
      <div className="h-5 w-1/3 rounded-full bg-purple-200/60 dark:bg-purple-900/50" />
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className={`h-3.5 rounded-full bg-purple-100/70 dark:bg-purple-900/30 ${
            idx === lines - 1 ? 'w-2/3' : 'w-full'
          }`}
        />
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, actionLabel, onAction }) {
  return (
    <div className="glass-card p-8 text-center flex flex-col items-center gap-3 max-w-md mx-auto">
      <div className="w-16 h-16 rounded-3xl bg-purple-100 dark:bg-purple-900/40 flex items-center justify-center text-primary">
        {Icon && <Icon className="w-8 h-8" />}
      </div>
      <h3 className="text-xl font-bold">{title}</h3>
      <p className="text-sm text-[var(--color-text-muted)]">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-2 px-5 py-2.5 btn-primary-gradient font-bold text-sm hover:opacity-95 transition"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
