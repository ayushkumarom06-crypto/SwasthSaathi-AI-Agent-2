-- =============================================================================
-- SwasthSaathi: 002_rls_and_views.sql
-- Row Level Security on every table, Storage policies, and privacy-safe
-- Leaderboard views exposing ONLY (nickname, companion_id, xp, league).
-- =============================================================================

-- Enable RLS on every table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.health_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tool_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_badges ENABLE ROW LEVEL SECURITY;

-- Profiles: user owns their own profile
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "profiles_delete_own" ON public.profiles
  FOR DELETE USING (user_id = auth.uid());

-- Health Notes: explicit user ownership
CREATE POLICY "health_notes_all_own" ON public.health_notes
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Documents
CREATE POLICY "documents_all_own" ON public.documents
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Conversations
CREATE POLICY "conversations_all_own" ON public.conversations
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Messages (via conversation ownership)
CREATE POLICY "messages_select_own" ON public.messages
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = messages.conversation_id AND c.user_id = auth.uid()
    )
  );
CREATE POLICY "messages_insert_own" ON public.messages
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = messages.conversation_id AND c.user_id = auth.uid()
    )
  );
CREATE POLICY "messages_delete_own" ON public.messages
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = messages.conversation_id AND c.user_id = auth.uid()
    )
  );

-- Agent Runs (via conversation ownership)
CREATE POLICY "agent_runs_select_own" ON public.agent_runs
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = agent_runs.conversation_id AND c.user_id = auth.uid()
    )
  );
CREATE POLICY "agent_runs_insert_own" ON public.agent_runs
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = agent_runs.conversation_id AND c.user_id = auth.uid()
    )
  );

-- Tool Calls (via agent_runs -> conversations ownership)
CREATE POLICY "tool_calls_select_own" ON public.tool_calls
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.agent_runs ar
      JOIN public.conversations c ON c.id = ar.conversation_id
      WHERE ar.id = tool_calls.agent_run_id AND c.user_id = auth.uid()
    )
  );
CREATE POLICY "tool_calls_insert_own" ON public.tool_calls
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.agent_runs ar
      JOIN public.conversations c ON c.id = ar.conversation_id
      WHERE ar.id = tool_calls.agent_run_id AND c.user_id = auth.uid()
    )
  );

-- Medications
CREATE POLICY "medications_all_own" ON public.medications
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Reminders
CREATE POLICY "reminders_all_own" ON public.reminders
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Audit Log (users can read/delete their own log; inserts primarily via backend or own session)
CREATE POLICY "audit_log_select_own" ON public.audit_log
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "audit_log_insert_own" ON public.audit_log
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "audit_log_delete_own" ON public.audit_log
  FOR DELETE USING (user_id = auth.uid());

-- Quiz Questions & Badges: read-only for authenticated users (server writes via service role)
CREATE POLICY "quiz_questions_read" ON public.quiz_questions
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "badges_read" ON public.badges
  FOR SELECT TO authenticated USING (true);

-- Quiz Attempts, User Stats, User Badges: read-only for own user (XP computed & written server-side)
CREATE POLICY "quiz_attempts_select_own" ON public.quiz_attempts
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "user_stats_select_own" ON public.user_stats
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "user_badges_select_own" ON public.user_badges
  FOR SELECT USING (user_id = auth.uid());

-- Privacy-Safe Leaderboard Views (opted-in users only; zero PII or health data)
CREATE OR REPLACE VIEW public.leaderboard AS
SELECT
  COALESCE(NULLIF(trim(p.nickname), ''), 'SaathiLearner') AS nickname,
  COALESCE(p.companion_settings->>'companionId', 'saathi-owl') AS companion_id,
  COALESCE(s.xp, 0) AS xp,
  CASE
    WHEN COALESCE(s.xp, 0) >= 1000 THEN 'Gold'
    WHEN COALESCE(s.xp, 0) >= 300 THEN 'Silver'
    ELSE 'Bronze'
  END AS league
FROM public.profiles p
JOIN public.user_stats s ON s.user_id = p.user_id
WHERE p.leaderboard_opt_in = true
  AND p.nickname IS NOT NULL
  AND length(trim(p.nickname)) > 0;

CREATE OR REPLACE VIEW public.leaderboard_weekly AS
SELECT
  COALESCE(NULLIF(trim(p.nickname), ''), 'SaathiLearner') AS nickname,
  COALESCE(p.companion_settings->>'companionId', 'saathi-owl') AS companion_id,
  CASE
    WHEN s.week_start_date = date_trunc('week', now())::date THEN COALESCE(s.weekly_xp, 0)
    ELSE 0
  END AS xp,
  CASE
    WHEN COALESCE(s.xp, 0) >= 1000 THEN 'Gold'
    WHEN COALESCE(s.xp, 0) >= 300 THEN 'Silver'
    ELSE 'Bronze'
  END AS league
FROM public.profiles p
JOIN public.user_stats s ON s.user_id = p.user_id
WHERE p.leaderboard_opt_in = true
  AND p.nickname IS NOT NULL
  AND length(trim(p.nickname)) > 0;

GRANT SELECT ON public.leaderboard TO authenticated;
GRANT SELECT ON public.leaderboard_weekly TO authenticated;

-- Private Storage Bucket for Medical Documents
INSERT INTO storage.buckets (id, name, public)
VALUES ('medical-documents', 'medical-documents', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "medical_docs_storage_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'medical-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "medical_docs_storage_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'medical-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "medical_docs_storage_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'medical-documents' AND (storage.foldername(name))[1] = auth.uid()::text);
