export const LANGUAGES = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'bn', label: 'Bengali', native: 'বাংলা' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు' },
  { code: 'mr', label: 'Marathi', native: 'मराठी' },
  { code: 'gu', label: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'ml', label: 'Malayalam', native: 'മലയാളം' },
  { code: 'pa', label: 'Punjabi', native: 'ਪੰਜਾਬੀ' },
];

export const TRANSLATIONS = {
  en: {
    disclaimer: 'SwasthSaathi gives general information, not medical advice. Always consult a qualified doctor.',
    nav: {
      home: 'Home',
      ask: 'Ask',
      reports: 'My Reports',
      care: 'Care Navigator',
      medicines: 'Medicine Tracker',
      firstAid: 'First Aid',
      brainBoost: 'Brain Boost',
      myData: 'My Data',
      settings: 'Settings',
    },
    quickActions: {
      report: 'Explain my report',
      prescription: 'Explain my prescription',
      doctor: 'Which doctor should I see?',
      schemes: 'Health schemes for me',
      firstAid: 'First aid help',
    },
    askPlaceholder: 'Ask in your language, paste report values, or speak using the mic...',
    understoodTitle: 'Here is what I understood',
    confirmExplain: 'Confirm & Explain',
    listen: 'Listen',
    stopListening: 'Stop',
  },
  hi: {
    disclaimer: 'स्वास्थ्यसाथी केवल सामान्य जानकारी देता है, डॉक्टरी सलाह नहीं। हमेशा योग्य डॉक्टर से सलाह लें।',
    nav: {
      home: 'होम',
      ask: 'पूछें',
      reports: 'मेरी रिपोर्ट',
      care: 'डॉक्टर व योजनाएं',
      medicines: 'दवा ट्रैकर',
      firstAid: 'प्राथमिक उपचार',
      brainBoost: 'ब्रेन बूस्ट',
      myData: 'मेरा डेटा',
      settings: 'सेटिंग्स',
    },
    quickActions: {
      report: 'मेरी रिपोर्ट समझाएं',
      prescription: 'दवाई का पर्चा समझाएं',
      doctor: 'किस डॉक्टर को दिखाएं?',
      schemes: 'मेरे लिए स्वास्थ्य योजनाएं',
      firstAid: 'प्राथमिक उपचार मदद',
    },
    askPlaceholder: 'अपनी भाषा में पूछें, रिपोर्ट की जानकारी लिखें, या माइक से बोलें...',
    understoodTitle: 'मैंने जो समझा वह यहाँ है',
    confirmExplain: 'पुष्टि करें और समझाएं',
    listen: 'सुनें',
    stopListening: 'रोकें',
  },
};

export function getText(lang, path) {
  const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
  const parts = path.split('.');
  let cur = dict;
  for (const p of parts) {
    cur = cur?.[p];
  }
  if (cur !== undefined) return cur;

  let fallback = TRANSLATIONS.en;
  for (const p of parts) {
    fallback = fallback?.[p];
  }
  return fallback || path;
}
