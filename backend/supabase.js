import { createClient } from '@supabase/supabase-js';
import { env, isSupabaseConfigured } from './config/env.js';

/**
 * Service-role Supabase client for backend-only operations:
 * - Writing agent_runs, tool_calls, audit_log
 * - Server-side XP computation and quiz scoring
 * - Deleting all user data + storage files
 */
export const supabaseAdmin = isSupabaseConfigured()
  ? createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  : null;

/**
 * Creates a user-scoped Supabase client enforcing Row Level Security (RLS)
 * using the caller's Bearer JWT.
 */
export function createUserSupabaseClient(accessToken) {
  if (!isSupabaseConfigured() || !env.SUPABASE_ANON_KEY) {
    return null;
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Express middleware verifying the Supabase Bearer token.
 * Attaches req.user and req.supabase (RLS-scoped client).
 */
export async function requireAuth(req, res, next) {
  try {
    if (!isSupabaseConfigured() || !supabaseAdmin) {
      return res.status(503).json({
        error: 'Supabase is not configured on the backend. Check backend/.env.',
      });
    }

    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token) {
      return res.status(401).json({ error: 'Missing Authorization Bearer token' });
    }

    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) {
      return res.status(401).json({ error: 'Invalid or expired session token' });
    }

    req.user = data.user;
    req.accessToken = token;
    req.supabase = createUserSupabaseClient(token);
    return next();
  } catch (err) {
    console.error('Auth middleware error:', err);
    return res.status(500).json({ error: 'Authentication verification failed' });
  }
}

/**
 * Writes an entry to audit_log using service role (fails softly so it never breaks user flows).
 */
export async function logAudit(userId, action, detail = {}) {
  if (!supabaseAdmin || !userId) return;
  try {
    await supabaseAdmin.from('audit_log').insert({
      user_id: userId,
      action,
      detail,
    });
  } catch (err) {
    console.warn('Failed to write audit_log:', err.message);
  }
}
