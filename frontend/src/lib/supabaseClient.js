import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isFrontendSupabaseConfigured = Boolean(
  supabaseUrl &&
    !supabaseUrl.includes('your-project-ref') &&
    supabaseAnonKey &&
    !supabaseAnonKey.includes('your_')
);

export const supabase = isFrontendSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;
