import React, { useEffect, useState, useRef } from 'react';
import { HeartPulse, Mic, MicOff, Volume2, VolumeX, PhoneCall, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { fetchFirstAidTopics } from '../lib/api.js';
import { useApp } from '../context/AppContext.jsx';
import {
  isSpeechRecognitionSupported,
  startSpeechRecognition,
  speakText,
  stopSpeaking,
} from '../lib/speech.js';

export function FirstAidPage() {
  const { language, addToast } = useApp();
  const [topics, setTopics] = useState([]);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const recRef = useRef(null);

  useEffect(() => {
    fetchFirstAidTopics()
      .then((res) => {
        const list = res.topics || [];
        setTopics(list);
        if (list.length > 0) setSelected(list[0]);
      })
      .catch(() => {});
    return () => {
      recRef.current?.stop?.();
      stopSpeaking();
    };
  }, []);

  const filtered = topics.filter((t) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      t.topic.toLowerCase().includes(q) ||
      (t.aliases || []).some((a) => a.toLowerCase().includes(q))
    );
  });

  const handleVoiceSearch = () => {
    if (listening) {
      recRef.current?.stop?.();
      setListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      addToast('Voice search is unavailable in this browser; pick a topic or type above.', 'warning');
      return;
    }
    setListening(true);
    recRef.current = startSpeechRecognition({
      language,
      onResult: (transcript) => {
        setQuery(transcript);
        const match = topics.find(
          (t) =>
            t.topic.toLowerCase().includes(transcript.toLowerCase()) ||
            (t.aliases || []).some((a) => transcript.toLowerCase().includes(a))
        );
        if (match) setSelected(match);
      },
      onError: (msg) => {
        addToast(msg, 'warning');
        setListening(false);
      },
      onEnd: () => setListening(false),
    });
  };

  const readGuide = () => {
    if (!selected) return;
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const text = `${selected.topic}. ${selected.summary}. Steps: ${selected.steps.join('. ')}. ${selected.emergencyNumberNote}`;
    speakText(text, {
      language,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold heading-gradient">First-Aid Guide</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            Voice-first step-by-step basics. For life-threatening emergencies, call 108 / 112 right away.
          </p>
        </div>

        <a
          href="tel:112"
          className="px-4 py-2.5 rounded-2xl bg-rose-600 text-white font-extrabold text-sm inline-flex items-center gap-2 shadow-md"
        >
          <PhoneCall className="w-4 h-4" /> Emergency: 108 / 112
        </a>
      </div>

      {/* Voice + Text Topic Search */}
      <div className="glass-card p-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleVoiceSearch}
          className={`px-4 py-2.5 rounded-2xl font-bold text-sm flex items-center gap-2 border ${
            listening ? 'bg-rose-500 text-white border-rose-500 animate-pulse' : 'border-primary/40 text-primary'
          }`}
        >
          {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          {listening ? 'Stop' : 'Speak Topic'}
        </button>

        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search first-aid topic (burns, choking, fainting, snakebite, fever...)"
          className="flex-1 min-w-[200px] px-4 py-2.5 rounded-2xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-sm"
        />
      </div>

      {/* Topic Pills */}
      <div className="flex flex-wrap gap-2">
        {filtered.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              stopSpeaking();
              setSpeaking(false);
              setSelected(t);
            }}
            className={`px-4 py-2 rounded-2xl text-xs font-extrabold border transition ${
              selected?.id === t.id
                ? 'btn-primary-gradient border-transparent'
                : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-primary'
            }`}
          >
            {t.topic}
          </button>
        ))}
      </div>

      {/* Selected First-Aid Steps */}
      {selected && (
        <div className="glass-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <HeartPulse className="w-6 h-6 text-rose-500" />
              <h2 className="text-xl md:text-2xl font-extrabold">{selected.topic}</h2>
            </div>
            <button
              type="button"
              onClick={readGuide}
              className="px-4 py-2 rounded-2xl border border-[var(--color-border)] text-xs font-bold flex items-center gap-1.5"
            >
              {speaking ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4 text-primary" />}
              {speaking ? 'Stop Reading' : 'Read Aloud'}
            </button>
          </div>

          <p className="text-base font-bold">{selected.summary}</p>

          <div className="space-y-2.5">
            <h3 className="font-extrabold text-sm uppercase tracking-wider text-secondary">Step-by-Step</h3>
            <ol className="space-y-2">
              {selected.steps.map((step, i) => (
                <li
                  key={i}
                  className="flex items-start gap-3 p-3 rounded-2xl bg-white/60 dark:bg-black/20 border border-[var(--color-border)]"
                >
                  <span className="w-7 h-7 rounded-full bg-primary text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                    {i + 1}
                  </span>
                  <span className="text-sm font-semibold pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
          </div>

          {selected.doNotDo?.length > 0 && (
            <div className="rounded-2xl p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-400/60 space-y-1.5">
              <div className="font-extrabold text-sm text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" /> What NOT to Do
              </div>
              <ul className="list-disc list-inside text-sm font-semibold space-y-1">
                {selected.doNotDo.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-2xl p-4 bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-500/70 space-y-2">
            <div className="font-extrabold text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <PhoneCall className="w-4 h-4" /> Call Emergency Services Immediately If:
            </div>
            <ul className="space-y-1 text-sm font-bold">
              {selected.callEmergencyTriggers.map((trig, i) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{trig}</span>
                </li>
              ))}
            </ul>
            <p className="text-xs font-extrabold text-rose-700 dark:text-rose-300 pt-1">
              {selected.emergencyNumberNote}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
