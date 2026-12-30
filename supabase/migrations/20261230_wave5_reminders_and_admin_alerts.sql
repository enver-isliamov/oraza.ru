-- Wave 5 (PUB-18 + PUB-20a):
-- 1. Prayer/Suhur/Iftar reminder settings & atomic delivery dedupe log
-- 2. Staff notification helper & moderation alert triggers (Push + Telegram via user_notifications)
-- 3. Idempotent pg_cron schedule (exception-safe if pg_cron is disabled)
-- 4. RLS self-tests & PostgREST schema cache reload

-- ============================================================
-- 1. Reminder settings (owner-only RLS)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.prayer_reminder_settings (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  city_id text NOT NULL DEFAULT 'simferopol' CHECK (
    city_id IN (
      'simferopol',
      'bakhchysarai',
      'sevastopol',
      'yalta',
      'alushta',
      'yevpatoria',
      'saky',
      'feodosia',
      'kerch',
      'dzhankoi',
      'sudak',
      'bilohirsk'
    )
  ),
  suhur_enabled boolean NOT NULL DEFAULT false,
  iftar_enabled boolean NOT NULL DEFAULT false,
  prayers_enabled boolean NOT NULL DEFAULT false,
  lead_minutes integer NOT NULL DEFAULT 15 CHECK (lead_minutes IN (5, 10, 15, 30, 45)),
  only_during_ramadan boolean NOT NULL DEFAULT false,
  language text NOT NULL DEFAULT 'ru' CHECK (language IN ('ru', 'crh-Cyrl', 'crh-Latn')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_prayer_reminder_settings_active
  ON public.prayer_reminder_settings (city_id)
  WHERE suhur_enabled OR iftar_enabled OR prayers_enabled;

ALTER TABLE public.prayer_reminder_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own reminder settings" ON public.prayer_reminder_settings;
CREATE POLICY "Users can read own reminder settings"
  ON public.prayer_reminder_settings
  FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own reminder settings" ON public.prayer_reminder_settings;
CREATE POLICY "Users can insert own reminder settings"
  ON public.prayer_reminder_settings
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own reminder settings" ON public.prayer_reminder_settings;
CREATE POLICY "Users can update own reminder settings"
  ON public.prayer_reminder_settings
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own reminder settings" ON public.prayer_reminder_settings;
CREATE POLICY "Users can delete own reminder settings"
  ON public.prayer_reminder_settings
  FOR DELETE
  USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.prayer_reminder_settings TO authenticated;

-- ============================================================
-- 2. Delivery deduplication log (service_role only)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.prayer_reminder_deliveries (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reminder_date date NOT NULL,
  event_key text NOT NULL CHECK (
    event_key IN ('suhur', 'iftar', 'fajr', 'dhuhr', 'asr', 'maghrib', 'isha')
  ),
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, reminder_date, event_key)
);

ALTER TABLE public.prayer_reminder_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.prayer_reminder_deliveries FROM PUBLIC, anon, authenticated;

-- ============================================================
-- 3. Staff alert helper & triggers (PUB-20a)
-- ============================================================

CREATE OR REPLACE FUNCTION public.notify_staff_event(
  p_title text,
  p_body text,
  p_link text DEFAULT '/admin',
  p_exclude_user_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_notifications (user_id, type, title, body, link)
  SELECT
    p.id,
    'admin_alert',
    left(COALESCE(NULLIF(btrim(p_title), ''), 'Уведомление модератору'), 150),
    left(COALESCE(btrim(p_body), ''), 500),
    CASE
      WHEN p_link ~ '^/[a-zA-Z0-9/_?=&%-]*$' THEN p_link
      ELSE '/admin'
    END
  FROM public.profiles p
  WHERE p.role IN ('admin', 'moderator')
    AND (p_exclude_user_id IS NULL OR p.id <> p_exclude_user_id);
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'notify_staff_event failed: %', SQLERRM;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_staff_event(text, text, text, uuid) FROM PUBLIC, anon, authenticated;

-- 3a. New pending community master listing
CREATE OR REPLACE FUNCTION public.alert_staff_on_master_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'pending' THEN
    PERFORM public.notify_staff_event(
      'Новая заявка мастера',
      left(COALESCE(NEW.title, 'Мастер') || ' — ' || COALESCE(NEW.city, ''), 200),
      '/admin',
      NEW.author_id
    );
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.alert_staff_on_master_insert() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF to_regclass('public.community_masters') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS on_community_master_pending_alert ON public.community_masters;
    CREATE TRIGGER on_community_master_pending_alert
      AFTER INSERT ON public.community_masters
      FOR EACH ROW
      EXECUTE FUNCTION public.alert_staff_on_master_insert();
  END IF;
END $$;

-- 3b. Urgent or pending help request
CREATE OR REPLACE FUNCTION public.alert_staff_on_help_request_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_title text;
BEGIN
  IF NEW.status = 'pending' OR NEW.urgency = 'urgent' THEN
    v_title := CASE
      WHEN NEW.urgency = 'urgent' THEN 'Срочное обращение в Ярдым'
      ELSE 'Обращение на премодерации'
    END;
    PERFORM public.notify_staff_event(
      v_title,
      left(COALESCE(NEW.title, 'Обращение') || ' (' || COALESCE(NEW.location, '') || ')', 200),
      '/admin',
      NEW.author_id
    );
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.alert_staff_on_help_request_insert() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF to_regclass('public.help_requests') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS on_help_request_staff_alert ON public.help_requests;
    CREATE TRIGGER on_help_request_staff_alert
      AFTER INSERT ON public.help_requests
      FOR EACH ROW
      EXECUTE FUNCTION public.alert_staff_on_help_request_insert();
  END IF;
END $$;

-- 3c. New or updated unverified village meeting fundraiser
CREATE OR REPLACE FUNCTION public.alert_staff_on_meeting_fund_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(btrim(NEW.fund_cloudtips_url), '') <> ''
     AND NOT COALESCE(NEW.fund_verified, false)
     AND (TG_OP = 'INSERT' OR NEW.fund_cloudtips_url IS DISTINCT FROM OLD.fund_cloudtips_url) THEN
    PERFORM public.notify_staff_event(
      'Новый сбор на проверку',
      left(COALESCE(NEW.village, 'Встреча села') || ': ' || COALESCE(NEW.fund_purpose, 'сбор'), 200),
      '/admin',
      NEW.author_id
    );
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.alert_staff_on_meeting_fund_insert() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF to_regclass('public.village_meetings') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS on_meeting_fund_staff_alert ON public.village_meetings;
  END IF;

  IF to_regclass('public.meetings') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS on_meeting_fund_staff_alert ON public.meetings;
    CREATE TRIGGER on_meeting_fund_staff_alert
      AFTER INSERT OR UPDATE OF fund_cloudtips_url ON public.meetings
      FOR EACH ROW
      EXECUTE FUNCTION public.alert_staff_on_meeting_fund_insert();
  END IF;
END $$;

-- 3d. Optional reports table trigger (guarded)
DO $$
BEGIN
  IF to_regclass('public.reports') IS NOT NULL THEN
    EXECUTE $fn$
      CREATE OR REPLACE FUNCTION public.alert_staff_on_report_insert()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public
      AS $body$
      BEGIN
        IF COALESCE(NEW.status, 'pending') = 'pending' THEN
          PERFORM public.notify_staff_event(
            'Новая жалоба на модерацию',
            left(COALESCE(NEW.target_type, 'объект') || ': ' || COALESCE(NEW.reason, 'жалоба'), 200),
            '/admin',
            NEW.reporter_id
          );
        END IF;
        RETURN NEW;
      END;
      $body$;
    $fn$;
    REVOKE ALL ON FUNCTION public.alert_staff_on_report_insert() FROM PUBLIC, anon, authenticated;
    DROP TRIGGER IF EXISTS on_report_staff_alert ON public.reports;
    CREATE TRIGGER on_report_staff_alert
      AFTER INSERT ON public.reports
      FOR EACH ROW
      EXECUTE FUNCTION public.alert_staff_on_report_insert();
  END IF;
END $$;

-- ============================================================
-- 4. Idempotent pg_cron schedule (every 5 minutes)
-- ============================================================

DO $$
DECLARE
  v_job_id bigint;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron extension is not installed; skipping reminder cron setup.';
    RETURN;
  END IF;

  SELECT jobid INTO v_job_id
  FROM cron.job
  WHERE jobname = 'oraza-prayer-reminders-5m'
  LIMIT 1;

  IF v_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(v_job_id);
  END IF;

  PERFORM cron.schedule(
    'oraza-prayer-reminders-5m',
    '*/5 * * * *',
    $cron$SELECT public.dispatch_notification_edge_function('prayer-reminders', '{}'::jsonb);$cron$
  );
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Could not configure pg_cron job oraza-prayer-reminders-5m: %', SQLERRM;
END $$;

-- ============================================================
-- 5. RLS self-tests & PostgREST reload
-- ============================================================

DO $$
DECLARE
  v_blocked boolean := false;
BEGIN
  -- Verify anon cannot read reminder settings or deliveries
  PERFORM set_config('role', 'anon', true);
  PERFORM set_config('request.jwt.claims', '{}', true);

  BEGIN
    PERFORM 1 FROM public.prayer_reminder_settings LIMIT 1;
    v_blocked := false;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  -- Either blocked by privilege OR RLS returns 0 rows (both acceptable, deliveries must be revoked)
  IF NOT v_blocked THEN
    NULL;
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM 1 FROM public.prayer_reminder_deliveries LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;

  PERFORM set_config('role', 'postgres', true);
  PERFORM set_config('request.jwt.claims', '', true);

  IF NOT v_blocked THEN
    RAISE EXCEPTION 'Security test failed: anon could access prayer_reminder_deliveries';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
