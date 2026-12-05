import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  FileText,
  Pill,
  Stethoscope,
  ShieldCheck,
  HeartPulse,
  Flame,
  Sparkles,
  Clock,
  ArrowRight,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { getText } from '../lib/i18n.js';
import { fetchMedications, fetchFactOfTheDay, fetchQuizOverview } from '../lib/api.js';
import { CompanionRig } from '../components/companion/CompanionRig.jsx';

function getTimeGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

export function HomePage({ onNavigate, onStartAskPreset, onOpenCustomizer }) {
  const { language, profile, reduceMotion, streakCount, setStreakCount, setUserXp } = useApp();
  const [meds, setMeds] = useState([]);
  const [factOfDay, setFactOfDay] = useState(
    'Pairing iron-rich plant foods like spinach or lentils with vitamin C (like lemon or amla) helps your body absorb iron better.'
  );

  useEffect(() => {
    fetchMedications()
      .then((res) => setMeds(res.medications || []))
      .catch(() => {});
    fetchFactOfTheDay()
      .then((res) => {
        if (res?.fact) setFactOfDay(res.fact);
      })
      .catch(() => {});
    fetchQuizOverview()
      .then((ov) => {
        if (ov?.stats) {
          setStreakCount(ov.stats.streakCount || 0);
          setUserXp(ov.stats.xp || 0);
        }
      })
      .catch(() => {});
  }, [setStreakCount, setUserXp]);

  const quickActions = [
    {
      id: 'report',
      label: getText(language, 'quickActions.report'),
      sub: 'Upload photo or type lab numbers',
      Icon: FileText,
      color: 'from-purple-500 to-indigo-500',
      onClick: () => onStartAskPreset('Explain my lab report: '),
    },
    {
      id: 'prescription',
      label: getText(language, 'quickActions.prescription'),
      sub: 'Understand medicines & safety tips',
      Icon: Pill,
      color: 'from-teal-500 to-emerald-500',
      onClick: () => onStartAskPreset('Explain my prescription: '),
    },
    {
      id: 'doctor',
      label: getText(language, 'quickActions.doctor'),
      sub: 'Find the right clinic or specialist',
      Icon: Stethoscope,
      color: 'from-sky-500 to-blue-500',
      onClick: () => onNavigate('care'),
    },
    {
      id: 'schemes',
      label: getText(language, 'quickActions.schemes'),
      sub: 'Check public health benefits & docs',
      Icon: ShieldCheck,
      color: 'from-amber-500 to-orange-500',
      onClick: () => onNavigate('care'),
    },
    {
      id: 'first-aid',
      label: getText(language, 'quickActions.firstAid'),
      sub: 'Step-by-step urgent care basics',
      Icon: HeartPulse,
      color: 'from-rose-500 to-pink-500',
      onClick: () => onNavigate('first-aid'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Greeting Card */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="hero-gradient rounded-[28px] p-6 md:p-8 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6"
      >
        <div className="space-y-2 max-w-xl">
          <p className="text-sm font-bold uppercase tracking-wider text-white/85">
            {getTimeGreeting()}, {profile.display_name || 'Friend'}
          </p>
          <h1 className="text-2xl md:text-4xl font-extrabold leading-tight">
            Simple, safe health guidance in your own language
          </h1>
          <p className="text-sm md:text-base text-white/90">
            Speak, snap a photo of a lab report or prescription, or type your question. SwasthSaathi explains clearly — without diagnosing.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onNavigate('ask')}
              className="px-5 py-3 rounded-2xl bg-white text-[#5B43D6] font-extrabold text-sm inline-flex items-center gap-2 shadow-md hover:scale-[1.02] transition"
            >
              Ask SwasthSaathi Now <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Companion Preview Slot (Modular SVG Rig) */}
        <button
          type="button"
          onClick={onOpenCustomizer}
          className="rounded-3xl bg-white/15 backdrop-blur-md border border-white/25 p-4 flex items-center gap-3.5 min-w-[230px] text-left hover:bg-white/20 transition"
        >
          <CompanionRig
            settings={profile.companion_settings}
            state="idle"
            streakCount={streakCount}
            reduceMotion={reduceMotion}
            sizeOverride={64}
          />
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-white/80">Your Companion</div>
            <div className="font-heading text-lg font-bold">
              {profile.companion_settings?.customName || 'Saathi'}
            </div>
            <div className="text-xs text-white/85 underline">Customize</div>
          </div>
        </button>
      </motion.section>

      {/* Quick-Action Health Tiles (Core Product First) */}
      <section className="space-y-3">
        <h2 className="text-xl font-extrabold">What would you like help with?</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {quickActions.map((tile) => {
            const Icon = tile.Icon;
            return (
              <motion.button
                key={tile.id}
                type="button"
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.98 }}
                onClick={tile.onClick}
                className="glass-card p-4 text-left flex flex-col gap-3 hover:border-primary/40 transition"
              >
                <div className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${tile.color} text-white flex items-center justify-center shadow-sm`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-extrabold text-sm leading-snug">{tile.label}</div>
                  <div className="text-xs text-[var(--color-text-muted)] mt-1">{tile.sub}</div>
                </div>
              </motion.button>
            );
          })}
        </div>
      </section>

      {/* Reminders + Supporting Streak & Fact of the Day */}
      <section className="grid md:grid-cols-3 gap-4">
        <div className="glass-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-base flex items-center gap-2">
              <Clock className="w-4 h-4 text-secondary" /> Today&apos;s Medicine Reminders
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('medicines')}
              className="text-xs font-bold text-primary hover:underline"
            >
              Open Tracker
            </button>
          </div>
          {meds.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">
              Set up your daily medicine schedule and reminders in Medicine Tracker so you never miss a dose.
            </p>
          ) : (
            <ul className="space-y-1.5 text-sm font-semibold">
              {meds.slice(0, 3).map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">{m.name} {m.dosage ? `(${m.dosage})` : ''}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-700 dark:text-teal-300">
                    {(m.schedule || []).join(', ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="glass-card p-5 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-base flex items-center gap-2">
              <Flame className="w-4 h-4 text-accentCoral" /> Learning Streak
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('brain-boost')}
              className="text-xs font-bold text-primary hover:underline"
            >
              Brain Boost
            </button>
          </div>
          <div className="text-3xl font-extrabold text-primary">{streakCount} Days</div>
          <p className="text-xs text-[var(--color-text-muted)]">
            Explore daily science & health literacy quizzes in Brain Boost (optional & just for fun!).
          </p>
        </div>

        <div className="glass-card p-5 space-y-2">
          <h3 className="font-extrabold text-base flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-accentYellow" /> Fact of the Day
          </h3>
          <p className="text-sm font-semibold">{factOfDay}</p>
        </div>
      </section>
    </div>
  );
}
