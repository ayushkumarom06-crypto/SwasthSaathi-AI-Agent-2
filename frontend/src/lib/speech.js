const LANG_TO_BCP47 = {
  en: 'en-IN',
  hi: 'hi-IN',
  bn: 'bn-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  mr: 'mr-IN',
  gu: 'gu-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
  pa: 'pa-IN',
};

export function isSpeechRecognitionSupported() {
  return typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function isSpeechSynthesisSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function startSpeechRecognition({
  language = 'en',
  onResult,
  onError,
  onEnd,
}) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    onError?.('Voice input is not supported in this browser. Please type your message instead.');
    return null;
  }

  const recognition = new SR();
  recognition.lang = LANG_TO_BCP47[language] || 'en-IN';
  recognition.interimResults = true;
  recognition.continuous = false;

  recognition.onresult = (event) => {
    let transcript = '';
    let isFinal = false;
    for (let i = event.resultIndex; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
      if (event.results[i].isFinal) isFinal = true;
    }
    onResult?.(transcript.trim(), isFinal);
  };

  recognition.onerror = (event) => {
    const msg =
      event.error === 'not-allowed'
        ? 'Microphone permission was denied. You can type your question below.'
        : `Voice recognition error (${event.error}). Please try typing instead.`;
    onError?.(msg);
  };

  recognition.onend = () => {
    onEnd?.();
  };

  recognition.start();
  return recognition;
}

export function stopSpeaking() {
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
}

export function speakText(text, { language = 'en', pitch = 1.0, rate = 1.0, onStart, onEnd } = {}) {
  if (!isSpeechSynthesisSupported() || !text) {
    onEnd?.();
    return false;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const bcp = LANG_TO_BCP47[language] || 'en-IN';
  utterance.lang = bcp;
  utterance.pitch = Math.min(2, Math.max(0.5, Number(pitch) || 1.0));
  utterance.rate = Math.min(1.8, Math.max(0.6, Number(rate) || 1.0));

  const voices = window.speechSynthesis.getVoices();
  const matching = voices.find((v) => v.lang.toLowerCase().startsWith(bcp.slice(0, 2).toLowerCase()));
  if (matching) utterance.voice = matching;

  utterance.onstart = () => onStart?.();
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();

  window.speechSynthesis.speak(utterance);
  return true;
}
