-- Access policy hardening, helper functions, trigger guards, and view updates.
-- Idempotent migration (Part 1 of 2): safe to run while the current frontend is live.

-- 0. Ensure supporting tables, columns, and base grants exist
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS trust_score integer DEFAULT 100;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS badges jsonb DEFAULT '[]'::jsonb;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'meetings' AND column_name = 'fund_target'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'meetings' AND column_name = 'fund_goal'
  ) THEN
    ALTER TABLE public.meetings RENAME COLUMN fund_target TO fund_goal;
  END IF;
END $$;

ALTER TABLE public.meetings ADD COLUMN IF NOT EXISTS fund_goal numeric;
ALTER TABLE public.meetings ADD COLUMN IF NOT EXISTS fund_current numeric DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type text NOT NULL,
  target_id text NOT NULL,
  reason text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT audit_logs_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text,
  link text,
  is_read boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.meeting_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid REFERENCES public.meetings(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  UNIQUE (meeting_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.prayer_completions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  date date NOT NULL,
  prayer_key text NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE (user_id, date, prayer_key)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.reports, public.user_notifications, public.meeting_subscriptions, public.prayer_completions TO authenticated;
GRANT SELECT ON public.audit_logs TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM anon, authenticated;

-- 1. Role helper functions
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin', 'moderator')
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_staff() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_staff() TO anon, authenticated;

-- 2. Protect system-managed columns on public.profiles
-- Invoker mode ensures current_user reflects anon/authenticated on direct client writes,
-- while trusted database routines and service operations proceed normally.
CREATE OR REPLACE FUNCTION public.guard_profile_privileged_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.trust_score IS DISTINCT FROM OLD.trust_score
       OR NEW.badges IS DISTINCT FROM OLD.badges THEN
      RAISE EXCEPTION 'Forbidden: protected profile fields cannot be modified directly'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_guard_profile_privileged_fields ON public.profiles;
CREATE TRIGGER tr_guard_profile_privileged_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_privileged_fields();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Profiles are viewable by everyone" ON public.profiles;
CREATE POLICY "Profiles are viewable by everyone"
  ON public.profiles FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- 3. Role management and moderation logging RPCs
DROP FUNCTION IF EXISTS public.set_user_role(uuid, text);
CREATE FUNCTION public.set_user_role(target_user_id uuid, new_role text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied: only administrators can change roles'
      USING ERRCODE = '42501';
  END IF;

  IF new_role NOT IN ('user', 'moderator', 'admin') THEN
    RAISE EXCEPTION 'Invalid role: %', new_role
      USING ERRCODE = '22023';
  END IF;

  IF target_user_id = auth.uid() AND new_role <> 'admin' THEN
    RAISE EXCEPTION 'Administrators cannot remove their own admin role'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.profiles
  SET role = new_role
  WHERE id = target_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target user not found'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.set_user_role(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_user_role(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.log_admin_action(
  p_action text,
  p_target_type text,
  p_target_id text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'Access denied: only staff members can log moderation actions'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.audit_logs (admin_id, action, target_type, target_id)
  VALUES (auth.uid(), p_action, p_target_type, p_target_id);
END;
$$;

REVOKE ALL ON FUNCTION public.log_admin_action(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_admin_action(text, text, text) TO authenticated;

-- 4. Guard moderation state transitions on public.help_requests
CREATE OR REPLACE FUNCTION public.guard_help_request_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated')
     AND OLD.status IN ('pending', 'rejected')
     AND NEW.status = 'active'
     AND NOT public.is_staff() THEN
    RAISE EXCEPTION 'Forbidden: only staff can approve help requests'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_guard_help_request_status ON public.help_requests;
CREATE TRIGGER tr_guard_help_request_status
  BEFORE UPDATE ON public.help_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_help_request_status();

ALTER TABLE public.help_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Help requests are viewable by everyone" ON public.help_requests;
CREATE POLICY "Help requests are viewable by everyone"
  ON public.help_requests FOR SELECT
  USING (status = 'active' OR auth.uid() = author_id OR public.is_staff());

DROP POLICY IF EXISTS "Users can insert their own help requests" ON public.help_requests;
CREATE POLICY "Users can insert their own help requests"
  ON public.help_requests FOR INSERT
  WITH CHECK (auth.uid() = author_id AND status IN ('active', 'pending'));

DROP POLICY IF EXISTS "Users can update their own help requests" ON public.help_requests;
CREATE POLICY "Users can update their own help requests"
  ON public.help_requests FOR UPDATE
  USING (auth.uid() = author_id OR public.is_staff())
  WITH CHECK (auth.uid() = author_id OR public.is_staff());

DROP POLICY IF EXISTS "Users can delete their own help requests" ON public.help_requests;
CREATE POLICY "Users can delete their own help requests"
  ON public.help_requests FOR DELETE
  USING (auth.uid() = author_id OR public.is_staff());

-- 5. Reports and audit logs
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can insert reports" ON public.reports;
CREATE POLICY "Users can insert reports"
  ON public.reports FOR INSERT
  WITH CHECK (auth.uid() = reporter_id);

DROP POLICY IF EXISTS "Admins and moderators can see reports" ON public.reports;
DROP POLICY IF EXISTS "Staff can see reports" ON public.reports;
CREATE POLICY "Staff can see reports"
  ON public.reports FOR SELECT
  USING (public.is_staff());

DROP POLICY IF EXISTS "Staff can update reports" ON public.reports;
CREATE POLICY "Staff can update reports"
  ON public.reports FOR UPDATE
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Admins can delete reports" ON public.reports;
CREATE POLICY "Admins can delete reports"
  ON public.reports FOR DELETE
  USING (public.is_admin());

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can see audit logs" ON public.audit_logs;
DROP POLICY IF EXISTS "Staff can see audit logs" ON public.audit_logs;
CREATE POLICY "Staff can see audit logs"
  ON public.audit_logs FOR SELECT
  USING (public.is_staff());

DROP POLICY IF EXISTS "Admins can insert audit logs" ON public.audit_logs;

-- 6. Comment moderation policies
DO $$
BEGIN
  IF to_regclass('public.help_request_comments') IS NOT NULL THEN
    ALTER TABLE public.help_request_comments ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Authors can delete their own help request comments" ON public.help_request_comments;
    DROP POLICY IF EXISTS "Authors and staff can delete help request comments" ON public.help_request_comments;
    CREATE POLICY "Authors and staff can delete help request comments"
      ON public.help_request_comments FOR DELETE
      USING (auth.uid() = author_id OR public.is_staff());
  END IF;

  IF to_regclass('public.meeting_comments') IS NOT NULL THEN
    ALTER TABLE public.meeting_comments ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Authors can delete their own meeting comments" ON public.meeting_comments;
    DROP POLICY IF EXISTS "Authors and staff can delete meeting comments" ON public.meeting_comments;
    CREATE POLICY "Authors and staff can delete meeting comments"
      ON public.meeting_comments FOR DELETE
      USING (auth.uid() = author_id OR public.is_staff());
  END IF;
END $$;

-- 7. Meetings, meeting subscriptions, prayer completions, and notifications
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can update their own meetings" ON public.meetings;
CREATE POLICY "Users can update their own meetings"
  ON public.meetings FOR UPDATE
  USING (auth.uid() = author_id OR public.is_staff())
  WITH CHECK (auth.uid() = author_id OR public.is_staff());

DROP POLICY IF EXISTS "Admins can delete meetings" ON public.meetings;
CREATE POLICY "Admins can delete meetings"
  ON public.meetings FOR DELETE
  USING (public.is_admin());

ALTER TABLE public.meeting_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view relevant meeting subscriptions" ON public.meeting_subscriptions;
CREATE POLICY "Users can view relevant meeting subscriptions"
  ON public.meeting_subscriptions FOR SELECT
  USING (
    auth.uid() = user_id
    OR public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.meetings m
      WHERE m.id = meeting_id AND m.author_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can insert their own meeting subscriptions" ON public.meeting_subscriptions;
CREATE POLICY "Users can insert their own meeting subscriptions"
  ON public.meeting_subscriptions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own meeting subscriptions" ON public.meeting_subscriptions;
CREATE POLICY "Users can delete their own meeting subscriptions"
  ON public.meeting_subscriptions FOR DELETE
  USING (auth.uid() = user_id);

ALTER TABLE public.prayer_completions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can see their own prayer completions" ON public.prayer_completions;
CREATE POLICY "Users can see their own prayer completions"
  ON public.prayer_completions FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own prayer completions" ON public.prayer_completions;
CREATE POLICY "Users can insert their own prayer completions"
  ON public.prayer_completions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own prayer completions" ON public.prayer_completions;
CREATE POLICY "Users can delete their own prayer completions"
  ON public.prayer_completions FOR DELETE
  USING (auth.uid() = user_id);

ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can see their own notifications" ON public.user_notifications;
CREATE POLICY "Users can see their own notifications"
  ON public.user_notifications FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own notifications" ON public.user_notifications;
CREATE POLICY "Users can update their own notifications"
  ON public.user_notifications FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own notifications" ON public.user_notifications;
CREATE POLICY "Users can delete their own notifications"
  ON public.user_notifications FOR DELETE
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Staff can insert notifications" ON public.user_notifications;
CREATE POLICY "Staff can insert notifications"
  ON public.user_notifications FOR INSERT
  WITH CHECK (public.is_staff());

-- 8. Content tables (public read, role-restricted writes)
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['ethno_events', 'rituals', 'ritual_steps'] LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
      EXECUTE format('DROP POLICY IF EXISTS "Public read %s" ON public.%I', tbl, tbl);
      EXECUTE format('CREATE POLICY "Public read %s" ON public.%I FOR SELECT USING (true)', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "Staff insert %s" ON public.%I', tbl, tbl);
      EXECUTE format('CREATE POLICY "Staff insert %s" ON public.%I FOR INSERT WITH CHECK (public.is_staff())', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "Staff update %s" ON public.%I', tbl, tbl);
      EXECUTE format('CREATE POLICY "Staff update %s" ON public.%I FOR UPDATE USING (public.is_staff()) WITH CHECK (public.is_staff())', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "Staff delete %s" ON public.%I', tbl, tbl);
      EXECUTE format('CREATE POLICY "Staff delete %s" ON public.%I FOR DELETE USING (public.is_staff())', tbl, tbl);
    END IF;
  END LOOP;

  IF to_regclass('public.prayer_times') IS NOT NULL THEN
    ALTER TABLE public.prayer_times ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Public read prayer_times" ON public.prayer_times;
    CREATE POLICY "Public read prayer_times" ON public.prayer_times FOR SELECT USING (true);
    DROP POLICY IF EXISTS "Admins insert prayer_times" ON public.prayer_times;
    CREATE POLICY "Admins insert prayer_times" ON public.prayer_times FOR INSERT WITH CHECK (public.is_admin());
    DROP POLICY IF EXISTS "Admins update prayer_times" ON public.prayer_times;
    CREATE POLICY "Admins update prayer_times" ON public.prayer_times FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
    DROP POLICY IF EXISTS "Admins delete prayer_times" ON public.prayer_times;
    CREATE POLICY "Admins delete prayer_times" ON public.prayer_times FOR DELETE USING (public.is_admin());
  END IF;
END $$;

-- 9. Pin search_path on existing public routines
DO $$
DECLARE
  fn record;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = ANY (ARRAY[
        'set_user_role',
        'handle_new_user',
        'update_user_badges',
        'increment_trust_score_on_response',
        'increment_trust_score_on_request',
        'increment_trust_score_on_meeting',
        'notify_help_author',
        'notify_meeting_subscribers',
        'notify_push_service',
        'notify_telegram_service',
        'notify_mentions',
        'notify_comment_reply',
        'generate_telegram_auth_code',
        'log_admin_action',
        'check_help_request_limit'
      ])
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public', fn.sig);
  END LOOP;
END $$;

-- 10. Recreate views with explicit grants and safe arithmetic
DROP VIEW IF EXISTS public.help_requests_with_count;
CREATE VIEW public.help_requests_with_count
WITH (security_invoker = on) AS
SELECT
  hr.*,
  COUNT(r.id) AS responses_count
FROM public.help_requests hr
LEFT JOIN public.help_responses r ON r.request_id = hr.id
GROUP BY hr.id;

GRANT SELECT ON public.help_requests_with_count TO anon, authenticated;

DROP VIEW IF EXISTS public.meetings_with_stats;
CREATE VIEW public.meetings_with_stats
WITH (security_invoker = on) AS
SELECT
  m.*,
  COUNT(DISTINCT ma.user_id) AS attendees_count,
  COUNT(DISTINCT ms.user_id) AS subscribers_count,
  CASE
    WHEN m.fund_goal IS NOT NULL AND m.fund_goal > 0
      THEN ROUND((COALESCE(m.fund_current, 0)::numeric / m.fund_goal::numeric) * 100)::integer
    ELSE NULL
  END AS fund_progress
FROM public.meetings m
LEFT JOIN public.meeting_attendees ma ON ma.meeting_id = m.id
LEFT JOIN public.meeting_subscriptions ms ON ms.meeting_id = m.id
GROUP BY m.id;

GRANT SELECT ON public.meetings_with_stats TO anon, authenticated;

DROP VIEW IF EXISTS public.admin_stats;
CREATE VIEW public.admin_stats AS
SELECT
  (SELECT COUNT(*) FROM public.profiles) AS total_users,
  (SELECT COUNT(*) FROM public.profiles WHERE created_at >= NOW() - INTERVAL '7 days') AS new_users_week,
  (SELECT COUNT(*) FROM public.help_requests WHERE status = 'active') AS active_help,
  (SELECT COUNT(*) FROM public.help_requests WHERE status = 'active' AND urgency = 'urgent') AS urgent_help,
  (SELECT COUNT(*) FROM public.meetings WHERE status = 'upcoming') AS upcoming_meetings,
  (SELECT COUNT(*) FROM public.prayer_completions WHERE date = CURRENT_DATE) AS prayers_today,
  (SELECT COUNT(*) FROM public.help_requests) AS total_help_requests,
  (SELECT COUNT(*) FROM public.meetings) AS total_meetings,
  (SELECT COUNT(*) FROM public.ethno_events) AS total_events
WHERE public.is_admin();

REVOKE ALL ON public.admin_stats FROM anon;
GRANT SELECT ON public.admin_stats TO authenticated;
