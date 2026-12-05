import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { HeartHandshake, Globe, Sparkles, ShieldCheck, ArrowRight } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { LANGUAGES } from '../../lib/i18n.js';
import { CompanionRig } from '../companion/CompanionRig.jsx';

const STARTER_COMPANIONS = [
  { id: 'saathi-owl', name: 'Saathi the Owl', tagline: 'Calm & wise helper', emoji: '🦉', color: '#7C5CFC' },
  { id: 'bolt-robot', name: 'Bolt the Robot', tagline: 'Organized & clear', emoji: '🤖', color: '#14B8A6' },
  { id: 'mitti-cat', name: 'Mitti the Cat', tagline: 'Warm & gentle friend', emoji: '🐱', color: '#FF6B8B' },
];

export function OnboardingWizard({ onComplete }) {
  const { profile, updateProfile, addToast } = useApp();
  const [step, setStep] = useState(0);
  const [language, setLanguage] = useState(profile.preferred_language || 'en');
  const [displayName, setDisplayName] = useState(profile.display_name === 'Friend' ? '' : profile.display_name);
  const [companionId, setCompanionId] = useState(profile.companion_settings?.companionId || 'saathi-owl');
  const [consentAccepted, setConsentAccepted] = useState(false);

  const handleFinish = async () => {
    if (!consentAccepted) {
      addToast('Please read and accept the health & privacy notice to continue.', 'warning');
      return;
    }
    const chosen = STARTER_COMPANIONS.find((c) => c.id === companionId) || STARTER_COMPANIONS[0];
    await updateProfile({
      display_name: displayName.trim() || 'Friend',
      preferred_language: language,
      onboarding_completed: true,
      companion_settings: {
        ...(profile.companion_settings || {}),
        companionId: chosen.id,
        customName: chosen.name.split(' ')[0],
        bodyColor: chosen.color,
      },
    });
    addToast('Welcome to SwasthSaathi!', 'success');
    onComplete?.();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="glass-card bg-[var(--color-surface-solid)] max-w-lg w-full p-6 md:p-8 space-y-6"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl hero-gradient flex items-center justify-center text-white">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold">Welcome to SwasthSaathi</h2>
              <p className="text-xs text-[var(--color-text-muted)]">Step {step + 1} of 3</p>
            </div>
          </div>
          <div className="flex gap-1.5">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`h-2 rounded-full transition-all ${
                  i <= step ? 'w-6 bg-primary' : 'w-2 bg-purple-200 dark:bg-purple-800'
                }`}
              />
            ))}
          </div>
        </div>

        {step === 0 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-primary font-bold">
              <Globe className="w-5 h-5" />
              <span>Choose your language & name</span>
            </div>
            <div>
              <label className="block text-sm font-bold mb-1.5">Your Name (or family nickname)</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g., Asha, Ramesh"
                className="w-full px-4 py-3 rounded-2xl border border-[var(--color-border)] bg-white/70 dark:bg-black/20 focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <div>
              <label className="block text-sm font-bold mb-1.5">Preferred Language</label>
              <div className="grid grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
                {LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => setLanguage(l.code)}
                    className={`px-3 py-2.5 rounded-2xl text-left border transition flex items-center justify-between ${
                      language === l.code
                        ? 'border-primary bg-primary/10 font-bold text-primary'
                        : 'border-[var(--color-border)] hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <span className="text-sm">{l.native}</span>
                    <span className="text-xs text-[var(--color-text-muted)]">{l.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-secondary font-bold">
              <Sparkles className="w-5 h-5" />
              <span>Pick a gentle guide companion</span>
            </div>
            <p className="text-sm text-[var(--color-text-muted)]">
              Your companion helps make health guidance clear and welcoming. You can customize or turn it off anytime.
            </p>
            <div className="grid gap-3">
              {STARTER_COMPANIONS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCompanionId(c.id)}
                  className={`p-4 rounded-2xl border text-left flex items-center gap-4 transition ${
                    companionId === c.id
                      ? 'border-primary bg-primary/10 shadow-sm'
                      : 'border-[var(--color-border)] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <CompanionRig settings={{ companionId: c.id, bodyColor: c.color }} sizeOverride={54} />
                  <div className="flex-1">
                    <div className="font-bold">{c.name}</div>
                    <div className="text-xs text-[var(--color-text-muted)]">{c.tagline}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold">
              <ShieldCheck className="w-5 h-5" />
              <span>Health Safety & Privacy Promise</span>
            </div>
            <div className="rounded-2xl p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-300/60 text-sm space-y-2">
              <p className="font-bold">Important Health Notice:</p>
              <p>
                SwasthSaathi explains medical reports, prescriptions, and public health schemes in simple language. It{' '}
                <strong>never diagnoses conditions, prescribes medicines, or changes doses</strong>. Always consult a qualified doctor.
              </p>
            </div>
            <div className="rounded-2xl p-4 bg-teal-50 dark:bg-teal-950/30 border border-teal-300/50 text-sm space-y-1.5">
              <p className="font-bold">Your Privacy Control:</p>
              <p>
                Your documents and health notes stay private to your account. You can view, edit, or delete all your data anytime from <strong>My Data</strong>.
              </p>
            </div>
            <label className="flex items-start gap-3 cursor-pointer p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/5">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-1 w-4 h-4 accent-[#7C5CFC]"
              />
              <span className="text-sm font-semibold">
                I understand SwasthSaathi gives general health guidance, not medical diagnosis, and I consent to using it.
              </span>
            </label>
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="px-4 py-2.5 rounded-2xl border border-[var(--color-border)] text-sm font-bold"
            >
              Back
            </button>
          ) : (
            <div />
          )}

          {step < 2 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="px-5 py-2.5 btn-primary-gradient font-bold text-sm flex items-center gap-2"
            >
              Next <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="px-6 py-2.5 btn-primary-gradient font-bold text-sm"
            >
              Start Using SwasthSaathi
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
