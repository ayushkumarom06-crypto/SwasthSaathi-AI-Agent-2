import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Smile, SlidersHorizontal, X } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { CompanionRig } from './CompanionRig.jsx';
import { fetchRandomFunFact, fetchRandomJoke } from '../../lib/api.js';

export function FloatingCompanion({ onOpenCustomizer }) {
  const {
    profile,
    companionState,
    companionMessage,
    setCompanionMessage,
    companionSeriousMode,
    reduceMotion,
    streakCount = 0,
  } = useApp();

  const settings = profile.companion_settings || {};
  const enabled = settings.enabled !== false;
  const movementStyle = settings.movementStyle || 'wanders';

  const [bubbleOpen, setBubbleOpen] = useState(false);
  const [lookOffset, setLookOffset] = useState({ x: 0, y: 0 });
  const [corner, setCorner] = useState('bottom-right'); // bottom-right | bottom-left

  // Eyes follow cursor smoothly
  useEffect(() => {
    if (!enabled) return;
    const onMove = (e) => {
      const nx = (e.clientX / window.innerWidth - 0.5) * 7;
      const ny = (e.clientY / window.innerHeight - 0.5) * 7;
      setLookOffset({ x: nx, y: ny });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [enabled]);

  // Gentle corner hopping if movementStyle === 'wanders' and reduceMotion is off
  useEffect(() => {
    if (!enabled || reduceMotion || movementStyle !== 'wanders') {
      setCorner('bottom-right');
      return;
    }
    const timer = setInterval(() => {
      setCorner((prev) => (prev === 'bottom-right' ? 'bottom-left' : 'bottom-right'));
    }, 18000);
    return () => clearInterval(timer);
  }, [enabled, reduceMotion, movementStyle]);

  if (!enabled) return null;

  const handleFact = async () => {
    try {
      const res = await fetchRandomFunFact();
      setCompanionMessage(`Did you know? ${res.fact}`);
      setBubbleOpen(true);
    } catch {
      setCompanionMessage('Drinking clean water helps every cell in your body work smoothly!');
      setBubbleOpen(true);
    }
  };

  const handleJoke = async () => {
    if (companionSeriousMode) return;
    try {
      const res = await fetchRandomJoke();
      setCompanionMessage(`${res.setup} — ${res.punchline}`);
      setBubbleOpen(true);
    } catch {
      setCompanionMessage('Why did the skeleton stay calm? Nothing gets under its skin!');
      setBubbleOpen(true);
    }
  };

  const posClass =
    corner === 'bottom-left'
      ? 'bottom-20 md:bottom-6 left-4 md:left-72'
      : 'bottom-20 md:bottom-6 right-4';

  return (
    <motion.div
      drag={!reduceMotion}
      dragMomentum={false}
      className={`fixed ${posClass} z-30 no-print flex flex-col items-end gap-2 transition-all duration-700`}
    >
      <AnimatePresence>
        {(bubbleOpen || companionMessage) && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            className="glass-card bg-[var(--color-surface-solid)] p-3.5 max-w-[260px] text-xs space-y-2.5 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold text-primary">
                {settings.customName || 'Saathi'}
                {companionSeriousMode && (
                  <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    Care Mode
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={() => {
                  setBubbleOpen(false);
                  setCompanionMessage('');
                }}
                className="p-0.5 rounded-full hover:bg-black/5"
                aria-label="Close companion bubble"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <p className="font-semibold leading-snug">
              {companionMessage || 'Hi! Tap below for a quick health fact or to customize me.'}
            </p>

            <div className="flex flex-wrap gap-1.5 pt-1">
              <button
                type="button"
                onClick={handleFact}
                className="px-2.5 py-1 rounded-full bg-teal-500/15 text-teal-700 dark:text-teal-300 font-bold flex items-center gap-1"
              >
                <Sparkles className="w-3 h-3" /> Did you know?
              </button>
              {!companionSeriousMode && (
                <button
                  type="button"
                  onClick={handleJoke}
                  className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 font-bold flex items-center gap-1"
                >
                  <Smile className="w-3 h-3" /> Joke
                </button>
              )}
              <button
                type="button"
                onClick={onOpenCustomizer}
                className="px-2.5 py-1 rounded-full bg-purple-500/15 text-primary font-bold flex items-center gap-1"
              >
                <SlidersHorizontal className="w-3 h-3" /> Customize
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => setBubbleOpen((o) => !o)}
        className="rounded-full p-1 hover:scale-105 transition focus:outline-none focus:ring-2 focus:ring-primary"
        aria-label={`Toggle ${settings.customName || 'Saathi'} companion menu`}
        title="Drag me or click to interact"
      >
        <CompanionRig
          settings={settings}
          state={companionState}
          lookOffset={lookOffset}
          streakCount={streakCount}
          reduceMotion={reduceMotion}
        />
      </button>
    </motion.div>
  );
}
