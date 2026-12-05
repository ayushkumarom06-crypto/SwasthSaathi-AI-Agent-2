import React, { useState } from 'react';
import { HeartHandshake, Mail, Lock, Sparkles, ArrowRight } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import { useApp } from '../../context/AppContext.jsx';

export function AuthScreen() {
  const { addToast, setLocalPreviewMode } = useApp();
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const demoEmail = import.meta.env.VITE_DEMO_USER_EMAIL || 'demo@swasthsaathi.local';
  const demoPassword = import.meta.env.VITE_DEMO_USER_PASSWORD || 'DemoUser@2026!';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!supabase) {
      setLocalPreviewMode(true);
      return;
    }
    setLoading(true);
    try {
      const action =
        mode === 'signin'
          ? await supabase.auth.signInWithPassword({ email, password })
          : await supabase.auth.signUp({ email, password });

      if (action.error) throw action.error;
      addToast(mode === 'signin' ? 'Signed in!' : 'Account created! Check email if confirmation is enabled.', 'success');
    } catch (err) {
      addToast(err.message || 'Authentication failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    if (!supabase) {
      setLocalPreviewMode(true);
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: demoEmail,
        password: demoPassword,
      });
      if (error) throw error;
      addToast('Signed in as Demo User', 'success');
    } catch (err) {
      addToast(`Demo login note: ${err.message}. You can sign up or continue in local preview.`, 'warning');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="glass-card max-w-md w-full p-7 md:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-3xl hero-gradient flex items-center justify-center text-white shadow-lg">
            <HeartHandshake className="w-7 h-7" />
          </div>
          <h1 className="text-3xl font-extrabold heading-gradient">SwasthSaathi</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            Simple, safe health guidance in your own language
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider mb-1 text-[var(--color-text-muted)]">
              Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3.5 top-3.5 text-[var(--color-text-muted)]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-10 pr-4 py-3 rounded-2xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider mb-1 text-[var(--color-text-muted)]">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3.5 top-3.5 text-[var(--color-text-muted)]" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-3 rounded-2xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 btn-primary-gradient font-bold flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {mode === 'signin' ? 'Sign In' : 'Create Account'} <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="space-y-2.5 pt-2 border-t border-[var(--color-border)]">
          <button
            type="button"
            disabled={loading}
            onClick={handleDemoLogin}
            className="w-full py-2.5 rounded-2xl border border-primary/40 bg-primary/10 text-primary font-bold text-sm flex items-center justify-center gap-2 hover:bg-primary/15 transition"
          >
            <Sparkles className="w-4 h-4" /> Quick Demo User Login
          </button>

          <button
            type="button"
            onClick={() => setMode((m) => (m === 'signin' ? 'signup' : 'signin'))}
            className="w-full text-center text-xs font-bold text-[var(--color-text-muted)] hover:text-primary pt-1"
          >
            {mode === 'signin' ? 'New here? Create a free account' : 'Already have an account? Sign in'}
          </button>
        </div>

        <p className="text-[11px] text-center text-[var(--color-text-muted)]">
          SwasthSaathi gives general information, not medical advice. Always consult a qualified doctor.
        </p>
      </div>
    </div>
  );
}
