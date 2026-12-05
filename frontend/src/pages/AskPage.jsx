import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  MicOff,
  Upload,
  Send,
  Volume2,
  VolumeX,
  AlertOctagon,
  PhoneCall,
  HelpCircle,
  X,
  FileImage,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { getText } from '../lib/i18n.js';
import { submitIntake, submitChat } from '../lib/api.js';
import {
  isSpeechRecognitionSupported,
  startSpeechRecognition,
  speakText,
  stopSpeaking,
} from '../lib/speech.js';
import { UnderstoodInputCard } from '../components/health/UnderstoodInputCard.jsx';
import { ReportValueCard, PrescriptionSchedule } from '../components/health/HealthCards.jsx';
import { AgentTracePanel } from '../components/health/AgentTracePanel.jsx';
import { SkeletonCard } from '../components/ui/Primitives.jsx';

export function AskPage({ initialPrompt = '' }) {
  const {
    language,
    profile,
    addToast,
    setSessionReports,
    setCompanionState,
    setCompanionMessage,
    setCompanionSeriousMode,
  } = useApp();
  const [text, setText] = useState(initialPrompt);
  const [file, setFile] = useState(null);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [stage, setStage] = useState('compose'); // compose | loading_intake | review_intake | loading_explain | result
  const [conversationId, setConversationId] = useState(null);
  const [intakeData, setIntakeData] = useState(null);
  const [intakeTrace, setIntakeTrace] = useState([]);
  const [response, setResponse] = useState(null);

  const recognitionRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (initialPrompt) setText(initialPrompt);
  }, [initialPrompt]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop?.();
      stopSpeaking();
    };
  }, []);

  const toggleMic = () => {
    if (listening) {
      recognitionRef.current?.stop?.();
      setListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      addToast('Voice input is not supported in this browser. Please type your question below.', 'warning');
      return;
    }
    setListening(true);
    setCompanionState('listening');
    recognitionRef.current = startSpeechRecognition({
      language,
      onResult: (transcript) => setText(transcript),
      onError: (msg) => {
        addToast(msg, 'warning');
        setListening(false);
        setCompanionState('concerned');
      },
      onEnd: () => {
        setListening(false);
        setCompanionState('idle');
      },
    });
  };

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    if (selected.size > 10 * 1024 * 1024) {
      addToast('File exceeds 10 MB limit.', 'error');
      return;
    }
    setFile(selected);
  };

  const handleAnalyzeIntake = async (e) => {
    e?.preventDefault();
    if (!text.trim() && !file) {
      addToast('Please speak, type a question, or upload a report/prescription.', 'warning');
      return;
    }
    setStage('loading_intake');
    setCompanionState('thinking');
    setResponse(null);
    stopSpeaking();

    try {
      const res = await submitIntake({ text, language, file, conversationId });
      if (res.conversationId) setConversationId(res.conversationId);
      setIntakeTrace(res.trace || []);

      if (res.isEmergency) {
        setCompanionSeriousMode(true);
        setCompanionState('concerned');
        setCompanionMessage('Please seek emergency care immediately.');
        setResponse({
          isEmergency: true,
          reply: res.emergencyMessage,
          helplineNote: res.helplineNote,
          trace: res.trace || [],
          disclaimer: res.disclaimer,
        });
        setStage('result');
        return;
      }

      setCompanionSeriousMode(Boolean(res.disableFun));
      setCompanionState('idle');
      setIntakeData(res.understood);
      setStage('review_intake');
    } catch (err) {
      setCompanionState('concerned');
      addToast(err.message || 'Could not process input. Try typing key values directly.', 'error');
      setStage('compose');
    }
  };

  const handleConfirmAndExplain = async (confirmedIntake) => {
    setStage('loading_explain');
    setCompanionState('thinking');
    try {
      const res = await submitChat({
        message: text || confirmedIntake.summary,
        confirmedIntake,
        language: confirmedIntake.language || language,
        conversationId,
      });
      if (res.conversationId) setConversationId(res.conversationId);

      const combinedTrace = [...intakeTrace, ...(res.trace || [])];
      const fullResult = { ...res, trace: combinedTrace };
      setResponse(fullResult);
      setStage('result');

      setCompanionSeriousMode(Boolean(res.isEmergency || res.disableFun));
      setCompanionState(res.companion?.reactionState || (res.isEmergency ? 'concerned' : 'celebrating'));
      if (res.companion?.companionLine) {
        setCompanionMessage(res.companion.companionLine);
      }

      if (!res.isEmergency && (res.valueCards?.length > 0 || res.medicineCards?.length > 0)) {
        setSessionReports((prev) => [
          {
            id: `${Date.now()}`,
            created_at: new Date().toISOString(),
            doc_type: confirmedIntake.documentType,
            extracted_json: confirmedIntake,
            explanation: res.reply,
          },
          ...prev,
        ]);
      }
    } catch (err) {
      addToast(err.message || 'Explanation failed. Please try again.', 'error');
      setStage('review_intake');
    }
  };

  const handleSpeak = (content) => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const ok = speakText(content, {
      language: response?.language || language,
      pitch: profile.companion_settings?.voicePitch || 1.0,
      rate: profile.companion_settings?.voiceSpeed || 1.0,
      onStart: () => {
        setSpeaking(true);
        setCompanionState('speaking');
      },
      onEnd: () => {
        setSpeaking(false);
        setCompanionState('idle');
      },
    });
    if (!ok) {
      addToast('Text-to-speech is not available in this browser.', 'warning');
    }
  };

  const resetAsk = () => {
    stopSpeaking();
    setStage('compose');
    setIntakeData(null);
    setIntakeTrace([]);
    setResponse(null);
    setFile(null);
    setText('');
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold heading-gradient">Ask SwasthSaathi</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            Speak in your language, upload a lab report or prescription photo/PDF, or type below.
          </p>
        </div>
        {stage !== 'compose' && (
          <button
            type="button"
            onClick={resetAsk}
            className="px-4 py-2 rounded-2xl border border-[var(--color-border)] text-xs font-bold hover:bg-black/5 dark:hover:bg-white/10"
          >
            New Question
          </button>
        )}
      </div>

      {/* Input Composer */}
      <form onSubmit={handleAnalyzeIntake} className="glass-card p-5 space-y-4 no-print">
        <textarea
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={getText(language, 'askPlaceholder')}
          className="w-full px-4 py-3 rounded-2xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-base focus:outline-none focus:ring-2 focus:ring-primary"
          aria-label="Health question or report details"
        />

        {file && (
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-purple-500/10 border border-primary/30 text-xs font-bold">
            <FileImage className="w-4 h-4 text-primary" />
            <span className="truncate max-w-[220px]">{file.name}</span>
            <button
              type="button"
              onClick={() => setFile(null)}
              className="p-0.5 rounded-full hover:bg-black/10"
              aria-label="Remove attached file"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleMic}
              className={`px-4 py-2.5 rounded-2xl font-bold text-sm flex items-center gap-2 border transition ${
                listening
                  ? 'bg-rose-500 text-white border-rose-500 animate-pulse'
                  : 'border-[var(--color-border)] bg-white/70 dark:bg-black/20 hover:border-primary'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-primary" />}
              {listening ? 'Stop Mic' : 'Speak'}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2.5 rounded-2xl font-bold text-sm flex items-center gap-2 border border-[var(--color-border)] bg-white/70 dark:bg-black/20 hover:border-secondary transition"
            >
              <Upload className="w-4 h-4 text-secondary" />
              Photo / PDF
            </button>
          </div>

          <button
            type="submit"
            disabled={stage === 'loading_intake' || stage === 'loading_explain'}
            className="px-6 py-2.5 btn-primary-gradient font-bold text-sm flex items-center gap-2 disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            {stage === 'loading_intake' ? 'Reading...' : 'Analyze Input'}
          </button>
        </div>
      </form>

      {/* Loading States */}
      {(stage === 'loading_intake' || stage === 'loading_explain') && (
        <div className="space-y-3">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={2} />
        </div>
      )}

      {/* Step 2: Editable "Here is what I understood" Card */}
      {stage === 'review_intake' && intakeData && (
        <UnderstoodInputCard
          intake={intakeData}
          onConfirm={handleConfirmAndExplain}
          onCancel={() => setStage('compose')}
          loading={stage === 'loading_explain'}
        />
      )}

      {/* Final Guidance Result */}
      {stage === 'result' && response && (
        <div className="space-y-5">
          {response.isEmergency ? (
            <div
              role="alert"
              className="rounded-[26px] border-2 border-rose-500 bg-rose-50 dark:bg-rose-950/50 p-6 space-y-4 shadow-lg"
            >
              <div className="flex items-start gap-3">
                <AlertOctagon className="w-8 h-8 text-rose-600 shrink-0" />
                <div className="space-y-2">
                  <h2 className="text-xl font-extrabold text-rose-700 dark:text-rose-300">
                    Seek Emergency Care Now
                  </h2>
                  <p className="text-base font-bold">{response.reply}</p>
                  {response.helplineNote && (
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-rose-600 text-white text-sm font-extrabold">
                      <PhoneCall className="w-4 h-4" /> {response.helplineNote}
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleSpeak(response.reply)}
                className="px-4 py-2 rounded-2xl bg-white dark:bg-black/30 border border-rose-400 text-sm font-bold inline-flex items-center gap-2"
              >
                {speaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                {speaking ? getText(language, 'stopListening') : getText(language, 'listen')}
              </button>
            </div>
          ) : (
            <>
              {/* Plain Language Summary + TTS */}
              <div className="glass-card p-5 md:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-primary/15 text-primary uppercase">
                    {response.intent?.replace('_', ' ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSpeak(response.reply)}
                    className="no-print px-4 py-2 rounded-2xl border border-[var(--color-border)] bg-white/70 dark:bg-black/20 text-xs font-bold flex items-center gap-2 hover:border-primary"
                  >
                    {speaking ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4 text-primary" />}
                    {speaking ? getText(language, 'stopListening') : getText(language, 'listen')}
                  </button>
                </div>
                <p className="text-base leading-relaxed whitespace-pre-line font-semibold">
                  {response.reply}
                </p>
              </div>

              {/* Color-Coded Lab Value Cards */}
              {response.valueCards?.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-lg font-extrabold">Your Report Values</h3>
                  <div className="grid md:grid-cols-2 gap-3.5">
                    {response.valueCards.map((card, i) => (
                      <ReportValueCard key={i} card={card} />
                    ))}
                  </div>
                </div>
              )}

              {/* Printable Medicine Schedule */}
              <PrescriptionSchedule medicineCards={response.medicineCards} />

              {/* Questions to Ask Your Doctor */}
              {response.questionsForDoctor?.length > 0 && (
                <div className="glass-card p-5 space-y-3 border-l-4 border-secondary">
                  <h4 className="font-extrabold text-base flex items-center gap-2">
                    <HelpCircle className="w-5 h-5 text-secondary" /> Questions to Ask Your Doctor
                  </h4>
                  <ul className="space-y-2 list-disc list-inside text-sm font-semibold">
                    {response.questionsForDoctor.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          {/* Expandable Multi-Agent Trace Panel */}
          <AgentTracePanel trace={response.trace} />
        </div>
      )}
    </div>
  );
}
