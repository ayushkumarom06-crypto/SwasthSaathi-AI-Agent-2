import React, { useState } from 'react';
import { X, Lock, Sparkles, Volume2 } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import {
  COMPANION_CONFIGS,
  ACCESSORIES,
  COLOR_PALETTE,
  EYE_STYLES,
} from './companions.js';
import { CompanionRig } from './CompanionRig.jsx';
import { speakText } from '../../lib/speech.js';

export function CompanionCustomizerModal({ open, onClose }) {
  const { profile, updateProfile, reduceMotion, language, addToast, userXp = 0, streakCount = 0 } = useApp();
  const [draft, setDraft] = useState(() => ({
    ...(profile.companion_settings || {}),
  }));

  if (!open) return null;

  const unlocked = new Set(profile.unlocked_items || []);
  const isItemUnlocked = (id, reqXp) => reqXp === 0 || userXp >= reqXp || unlocked.has(id);

  const toggleAccessory = (acc) => {
    if (!isItemUnlocked(acc.id, acc.unlockXp)) {
      addToast(`Earn ${acc.unlockXp} Brain Boost XP to unlock ${acc.label}!`, 'info');
      return;
    }
    const current = draft.accessories || [];
    setDraft((prev) => ({
      ...prev,
      accessories: current.includes(acc.id)
        ? current.filter((x) => x !== acc.id)
        : [...current, acc.id],
    }));
  };

  const handleSave = async () => {
    await updateProfile({ companion_settings: draft });
    addToast('Companion updated!', 'success');
    onClose?.();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="glass-card bg-[var(--color-surface-solid)] max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary" />
            <h2 className="text-xl font-extrabold">Customize Your Companion</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Close customizer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid md:grid-cols-12 gap-5">
          {/* Live Preview */}
          <div className="md:col-span-5 rounded-3xl border border-[var(--color-border)] bg-gradient-to-br from-purple-500/10 to-teal-500/10 p-5 flex flex-col items-center justify-center gap-3">
            <CompanionRig
              settings={draft}
              state="celebrating"
              streakCount={streakCount}
              reduceMotion={reduceMotion}
              sizeOverride={132}
            />
            <div className="font-heading text-lg font-extrabold">{draft.customName || 'Saathi'}</div>
            <button
              type="button"
              onClick={() =>
                speakText(`Hello! I am ${draft.customName || 'Saathi'}, ready to help!`, {
                  language,
                  pitch: draft.voicePitch || 1,
                  rate: draft.voiceSpeed || 1,
                })
              }
              className="px-3.5 py-1.5 rounded-2xl border border-[var(--color-border)] bg-white/75 dark:bg-black/30 text-xs font-bold flex items-center gap-1.5"
            >
              <Volume2 className="w-3.5 h-3.5 text-primary" /> Test Voice
            </button>
            <label className="flex items-center gap-2 text-xs font-bold pt-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.enabled !== false}
                onChange={(e) => setDraft((p) => ({ ...p, enabled: e.target.checked }))}
                className="w-4 h-4 accent-[#7C5CFC]"
              />
              Show Floating Companion
            </label>
          </div>

          {/* Controls */}
          <div className="md:col-span-7 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Companion Name</label>
                <input
                  type="text"
                  value={draft.customName || ''}
                  onChange={(e) => setDraft((p) => ({ ...p, customName: e.target.value }))}
                  maxLength={24}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-sm font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Size</label>
                <select
                  value={draft.size || 'md'}
                  onChange={(e) => setDraft((p) => ({ ...p, size: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-sm font-bold"
                >
                  <option value="sm">Small</option>
                  <option value="md">Medium</option>
                  <option value="lg">Large</option>
                </select>
              </div>
            </div>

            {/* Companion Picker (3 starters + 7 config-only variants) */}
            <div>
              <label className="block text-xs font-bold mb-1.5">Choose Companion (10 Originals)</label>
              <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-1">
                {COMPANION_CONFIGS.map((c) => {
                  const unlockedItem = isItemUnlocked(c.id, c.unlockXp);
                  const active = draft.companionId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        if (!unlockedItem) {
                          addToast(`Unlock ${c.name} at ${c.unlockXp} Brain Boost XP!`, 'info');
                          return;
                        }
                        setDraft((p) => ({
                          ...p,
                          companionId: c.id,
                          customName: c.defaultName,
                          bodyColor: c.defaultColor,
                        }));
                      }}
                      className={`px-2.5 py-2 rounded-xl border text-left text-xs flex items-center justify-between ${
                        active
                          ? 'border-primary bg-primary/15 font-extrabold'
                          : unlockedItem
                          ? 'border-[var(--color-border)] hover:border-primary/40'
                          : 'border-[var(--color-border)] opacity-60'
                      }`}
                    >
                      <span className="truncate">{c.name}</span>
                      {!unlockedItem && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold">
                          <Lock className="w-3 h-3" /> {c.unlockXp}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Body Color Palette + Hue Slider */}
            <div className="space-y-2">
              <label className="block text-xs font-bold">Body Color & Hue</label>
              <div className="flex flex-wrap items-center gap-2">
                {COLOR_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, bodyColor: hex }))}
                    style={{ backgroundColor: hex }}
                    className={`w-6 h-6 rounded-full border-2 ${
                      draft.bodyColor === hex ? 'border-black dark:border-white scale-110' : 'border-transparent'
                    }`}
                    aria-label={`Color ${hex}`}
                  />
                ))}
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={draft.hue ?? 255}
                  onChange={(e) => {
                    const hue = Number(e.target.value);
                    setDraft((p) => ({ ...p, hue, bodyColor: `hsl(${hue}, 80%, 62%)` }));
                  }}
                  className="flex-1 min-w-[100px] accent-[#7C5CFC]"
                  aria-label="Hue slider"
                />
              </div>
            </div>

            {/* Eye Style & Movement */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Eye Style</label>
                <select
                  value={draft.eyeStyle || 'round'}
                  onChange={(e) => setDraft((p) => ({ ...p, eyeStyle: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-xs font-bold"
                >
                  {EYE_STYLES.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Movement Style</label>
                <select
                  value={draft.movementStyle || 'wanders'}
                  onChange={(e) => setDraft((p) => ({ ...p, movementStyle: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-xs font-bold"
                >
                  <option value="wanders">Wanders Corners</option>
                  <option value="stays">Stays Docked</option>
                  <option value="follows_cursor">Follows Cursor</option>
                </select>
              </div>
            </div>

            {/* Accessories */}
            <div>
              <label className="block text-xs font-bold mb-1.5">Accessories</label>
              <div className="flex flex-wrap gap-1.5">
                {ACCESSORIES.map((acc) => {
                  const unlockedAcc = isItemUnlocked(acc.id, acc.unlockXp);
                  const active = (draft.accessories || []).includes(acc.id);
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => toggleAccessory(acc)}
                      className={`px-2.5 py-1.5 rounded-full text-xs font-bold border flex items-center gap-1 ${
                        active
                          ? 'bg-primary text-white border-primary'
                          : unlockedAcc
                          ? 'border-[var(--color-border)]'
                          : 'border-[var(--color-border)] opacity-60'
                      }`}
                    >
                      {!unlockedAcc && <Lock className="w-3 h-3" />}
                      {acc.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Personality & Voice Sliders */}
            <div className="grid grid-cols-3 gap-2 text-xs font-bold">
              <div>
                <label className="block mb-1">Calm ↔ Playful</label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={draft.personality ?? 60}
                  onChange={(e) => setDraft((p) => ({ ...p, personality: Number(e.target.value) }))}
                  className="w-full accent-[#7C5CFC]"
                />
              </div>
              <div>
                <label className="block mb-1">Voice Pitch ({(draft.voicePitch || 1).toFixed(1)})</label>
                <input
                  type="range"
                  min={0.7}
                  max={1.5}
                  step={0.1}
                  value={draft.voicePitch ?? 1.0}
                  onChange={(e) => setDraft((p) => ({ ...p, voicePitch: Number(e.target.value) }))}
                  className="w-full accent-[#14B8A6]"
                />
              </div>
              <div>
                <label className="block mb-1">Voice Speed ({(draft.voiceSpeed || 1).toFixed(1)})</label>
                <input
                  type="range"
                  min={0.7}
                  max={1.4}
                  step={0.1}
                  value={draft.voiceSpeed ?? 1.0}
                  onChange={(e) => setDraft((p) => ({ ...p, voiceSpeed: Number(e.target.value) }))}
                  className="w-full accent-[#14B8A6]"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[var(--color-border)]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-2xl border border-[var(--color-border)] text-xs font-bold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 btn-primary-gradient text-xs font-bold"
          >
            Save Companion
          </button>
        </div>
      </div>
    </div>
  );
}
