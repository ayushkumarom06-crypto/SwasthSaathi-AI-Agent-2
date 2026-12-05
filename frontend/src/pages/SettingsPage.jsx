import React from 'react';
import { Moon, Volume2, Accessibility, Globe, RotateCcw, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { LANGUAGES } from '../lib/i18n.js';

export function SettingsPage({ onOpenCustomizer }) {
  const {
    language,
    setLanguage,
    darkMode,
    setDarkMode,
    reduceMotion,
    setReduceMotion,
    soundEffects,
    setSoundEffects,
    updateProfile,
    profile,
    addToast,
  } = useApp();

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold heading-gradient">Settings</h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          Customize language, accessibility, and app preferences.
        </p>
      </div>

      <div className="glass-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Globe className="w-5 h-5 text-primary" />
            <div>
              <div className="font-bold text-sm">Preferred Language</div>
              <div className="text-xs text-[var(--color-text-muted)]">Replies and speech use this language by default</div>
            </div>
          </div>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="px-3 py-2 rounded-2xl border border-[var(--color-border)] bg-white/80 dark:bg-black/30 text-sm font-bold"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.native} ({l.label})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--color-border)]">
          <div className="flex items-center gap-3">
            <Moon className="w-5 h-5 text-primary" />
            <div>
              <div className="font-bold text-sm">Dark Mode</div>
              <div className="text-xs text-[var(--color-text-muted)]">Deep indigo theme for comfortable night reading</div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={darkMode}
            onChange={(e) => setDarkMode(e.target.checked)}
            className="w-5 h-5 accent-[#7C5CFC] cursor-pointer"
            aria-label="Toggle dark mode"
          />
        </div>

        <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--color-border)]">
          <div className="flex items-center gap-3">
            <Accessibility className="w-5 h-5 text-secondary" />
            <div>
              <div className="font-bold text-sm">Reduce Motion</div>
              <div className="text-xs text-[var(--color-text-muted)]">Minimizes animations across cards and companion</div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={reduceMotion}
            onChange={(e) => setReduceMotion(e.target.checked)}
            className="w-5 h-5 accent-[#14B8A6] cursor-pointer"
            aria-label="Toggle reduce motion"
          />
        </div>

        <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--color-border)]">
          <div className="flex items-center gap-3">
            <Volume2 className="w-5 h-5 text-accentYellow" />
            <div>
              <div className="font-bold text-sm">Optional Sound Effects</div>
              <div className="text-xs text-[var(--color-text-muted)]">Gentle chimes on quiz/action completion (off by default)</div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={soundEffects}
            onChange={(e) => setSoundEffects(e.target.checked)}
            className="w-5 h-5 accent-[#7C5CFC] cursor-pointer"
            aria-label="Toggle sound effects"
          />
        </div>

        <div className="pt-3 border-t border-[var(--color-border)] flex items-center justify-between">
          <div>
            <div className="font-bold text-sm">Companion Mascot</div>
            <div className="text-xs text-[var(--color-text-muted)]">
              Show or customize {profile.companion_settings?.customName || 'Saathi'}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={profile.companion_settings?.enabled !== false}
              onChange={(e) =>
                updateProfile({
                  companion_settings: {
                    ...(profile.companion_settings || {}),
                    enabled: e.target.checked,
                  },
                })
              }
              className="w-5 h-5 accent-[#7C5CFC] cursor-pointer"
              aria-label="Toggle companion"
            />
            {onOpenCustomizer && (
              <button
                type="button"
                onClick={onOpenCustomizer}
                className="px-3.5 py-2 rounded-2xl border border-[var(--color-border)] text-xs font-bold flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-primary" /> Customize
              </button>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--color-border)] flex items-center justify-between">
          <div>
            <div className="font-bold text-sm">Onboarding Wizard</div>
            <div className="text-xs text-[var(--color-text-muted)]">
              Current name: {profile.display_name || 'Friend'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              updateProfile({ onboarding_completed: false });
              addToast('Onboarding wizard reopened', 'info');
            }}
            className="px-3.5 py-2 rounded-2xl border border-[var(--color-border)] text-xs font-bold flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Re-open Setup
          </button>
        </div>
      </div>
    </div>
  );
}
