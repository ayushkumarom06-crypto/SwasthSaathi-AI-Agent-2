-- =============================================================================
-- SwasthSaathi: 004_grants.sql
-- Explicit Postgres role grants for service_role and authenticated users
-- (ensures new Supabase sb_secret_ / sb_publishable_ keys have table access
-- while RLS still protects every user row).
-- =============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Service role (backend-only admin client)
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- Authenticated browser/user client (enforced by Row Level Security policies)
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.profiles,
  public.health_notes,
  public.documents,
  public.conversations,
  public.messages,
  public.agent_runs,
  public.tool_calls,
  public.medications,
  public.reminders,
  public.audit_log
TO authenticated;

GRANT SELECT ON
  public.quiz_questions,
  public.quiz_attempts,
  public.user_stats,
  public.badges,
  public.user_badges,
  public.leaderboard,
  public.leaderboard_weekly
TO authenticated;
