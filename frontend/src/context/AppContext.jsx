import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase, isFrontendSupabaseConfigured } from '../lib/supabaseClient.js';

const AppContext = createContext(null);

const DEFAULT_PROFILE = {
  display_name: 'Friend',
  preferred_language: 'en',
  age_range: 'adult',
  region: '',
  onboarding_completed: false,
  companion_settings: {
    enabled: true,
    companionId: 'saathi-owl',
    customName: 'Saathi',
    bodyColor: '#7C5CFC',
    hue: 255,
    eyeStyle: 'round',
    size: 'md',
    accessories: [],
    voicePitch: 1.0,
    voiceSpeed: 1.0,
    personality: 60,
    movementStyle: 'wanders',
  },
};

export function AppProvider({ children }) {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(!isFrontendSupabaseConfigured);
  const [localPreviewMode, setLocalPreviewMode] = useState(!isFrontendSupabaseConfigured);
  const [profile, setProfile] = useState(() => {
    try {
      const saved = localStorage.getItem('swasthsaathi_local_profile');
      return saved ? { ...DEFAULT_PROFILE, ...JSON.parse(saved) } : DEFAULT_PROFILE;
    } catch {
      return DEFAULT_PROFILE;
    }
  });

  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('swasthsaathi_dark') === 'true');
  const [reduceMotion, setReduceMotion] = useState(() => localStorage.getItem('swasthsaathi_reduce_motion') === 'true');
  const [soundEffects, setSoundEffects] = useState(() => localStorage.getItem('swasthsaathi_sounds') === 'true');
  const [toasts, setToasts] = useState([]);
  const [sessionReports, setSessionReports] = useState([]);
  const [companionState, setCompanionState] = useState('idle');
  const [companionMessage, setCompanionMessage] = useState('');
  const [companionSeriousMode, setCompanionSeriousMode] = useState(false);
  const [userXp, setUserXp] = useState(0);
  const [streakCount, setStreakCount] = useState(0);

  const addToast = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('swasthsaathi_dark', String(darkMode));
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reduceMotion);
    localStorage.setItem('swasthsaathi_reduce_motion', String(reduceMotion));
  }, [reduceMotion]);

  useEffect(() => {
    localStorage.setItem('swasthsaathi_sounds', String(soundEffects));
  }, [soundEffects]);

  const loadProfileFromSupabase = useCallback(async (userId) => {
    if (!supabase || !userId) return;
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (!error && data) {
      setProfile({ ...DEFAULT_PROFILE, ...data });
    }
  }, []);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data?.session || null);
      if (data?.session?.user) {
        loadProfileFromSupabase(data.session.user.id);
      }
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user) {
        setLocalPreviewMode(false);
        loadProfileFromSupabase(nextSession.user.id);
      }
    });

    return () => listener?.subscription?.unsubscribe();
  }, [loadProfileFromSupabase]);

  const updateProfileLocalOrRemote = useCallback(
    async (patch) => {
      const next = { ...profile, ...patch };
      setProfile(next);
      localStorage.setItem('swasthsaathi_local_profile', JSON.stringify(next));

      if (supabase && session?.user) {
        const { error } = await supabase
          .from('profiles')
          .update(patch)
          .eq('user_id', session.user.id);
        if (error) {
          addToast('Saved locally; cloud sync had an issue.', 'warning');
        }
      }
    },
    [profile, session, addToast]
  );

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setLocalPreviewMode(!isFrontendSupabaseConfigured);
  }, []);

  return (
    <AppContext.Provider
      value={{
        session,
        authReady,
        localPreviewMode,
        setLocalPreviewMode,
        profile,
        updateProfile: updateProfileLocalOrRemote,
        language: profile.preferred_language || 'en',
        setLanguage: (lang) => updateProfileLocalOrRemote({ preferred_language: lang }),
        darkMode,
        setDarkMode,
        reduceMotion,
        setReduceMotion,
        soundEffects,
        setSoundEffects,
        toasts,
        addToast,
        dismissToast,
        sessionReports,
        setSessionReports,
        companionState,
        setCompanionState,
        companionMessage,
        setCompanionMessage,
        companionSeriousMode,
        setCompanionSeriousMode,
        userXp,
        setUserXp,
        streakCount,
        setStreakCount,
        signOut,
        isSupabaseConfigured: isFrontendSupabaseConfigured,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
