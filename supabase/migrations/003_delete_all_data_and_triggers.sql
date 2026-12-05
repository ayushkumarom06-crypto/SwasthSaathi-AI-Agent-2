-- =============================================================================
-- SwasthSaathi: 003_delete_all_data_and_triggers.sql
-- Updated_at triggers, automatic user bootstrap on signup, and complete data wipe.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_health_notes_updated_at ON public.health_notes;
CREATE TRIGGER trg_health_notes_updated_at
  BEFORE UPDATE ON public.health_notes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_conversations_updated_at ON public.conversations;
CREATE TRIGGER trg_conversations_updated_at
  BEFORE UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Automatically initialize profile & user_stats row when a user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', 'Friend'))
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_stats (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Delete all data belonging to a user across all application tables.
-- Storage objects are removed by the backend using Supabase Storage API before/alongside this.
CREATE OR REPLACE FUNCTION public.delete_all_user_data(target_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.user_badges WHERE user_id = target_user_id;
  DELETE FROM public.quiz_attempts WHERE user_id = target_user_id;
  DELETE FROM public.user_stats WHERE user_id = target_user_id;
  DELETE FROM public.reminders WHERE user_id = target_user_id;
  DELETE FROM public.medications WHERE user_id = target_user_id;
  DELETE FROM public.conversations WHERE user_id = target_user_id;
  DELETE FROM public.documents WHERE user_id = target_user_id;
  DELETE FROM public.health_notes WHERE user_id = target_user_id;
  DELETE FROM public.audit_log WHERE user_id = target_user_id;
  DELETE FROM public.profiles WHERE user_id = target_user_id;

  -- Re-initialize clean blank profile & stats so active session remains functional until logout
  INSERT INTO public.profiles (user_id, display_name)
  VALUES (target_user_id, 'Friend')
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_stats (user_id)
  VALUES (target_user_id)
  ON CONFLICT (user_id) DO NOTHING;
END;
$$;
