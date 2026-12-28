-- PUB-14 Koydeshler 2.0: village_id links, anonymized village member counts,
-- verified organizers/fundraisers with anti-fraud URL-change reset triggers,
-- fundraiser photo reports table + Storage bucket (fund-reports), and updated views.
-- Idempotent migration: safe to re-run on live database.

-- 1. Add village_id to public.profiles, indexes, and refresh non-contact column SELECT grants
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS village_id text;

CREATE INDEX IF NOT EXISTS idx_profiles_village_id
  ON public.profiles (village_id)
  WHERE village_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_village_lower
  ON public.profiles (lower(village))
  WHERE village IS NOT NULL;

GRANT USAGE ON SCHEMA public TO anon, authenticated;

DO $$
DECLARE
  safe_cols text;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position)
  INTO safe_cols
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'profiles'
    AND column_name NOT IN ('email', 'phone');

  IF safe_cols IS NULL THEN
    RAISE EXCEPTION 'No selectable columns resolved for public.profiles';
  END IF;

  EXECUTE 'REVOKE SELECT ON public.profiles FROM anon, authenticated';
  EXECUTE format('GRANT SELECT (%s) ON public.profiles TO anon, authenticated', safe_cols);
END $$;

-- Verify SELECT works under both authenticated and anon roles
DO $$
BEGIN
  SET LOCAL ROLE authenticated;
  PERFORM id, name, username, avatar_url, role, provider, language, village, village_id, trust_score, badges, created_at
  FROM public.profiles
  LIMIT 1;
  RESET ROLE;

  SET LOCAL ROLE anon;
  PERFORM id, name, username, avatar_url, role, provider, language, village, village_id, trust_score, badges, created_at
  FROM public.profiles
  LIMIT 1;
  RESET ROLE;
END $$;

-- 2. Anonymized village member count RPCs (no personal data exposed)
CREATE OR REPLACE FUNCTION public.get_village_counts()
RETURNS TABLE (village_id text, members_count integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.village_id, count(*)::integer AS members_count
  FROM public.profiles p
  WHERE p.village_id IS NOT NULL
    AND btrim(p.village_id) <> ''
  GROUP BY p.village_id;
$$;

REVOKE ALL ON FUNCTION public.get_village_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_village_counts() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_village_members_count(
  p_village_id text DEFAULT NULL,
  p_village_name text DEFAULT NULL
)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_village_id IS NOT NULL AND btrim(p_village_id) <> '' THEN (
      SELECT count(*)::integer
      FROM public.profiles p
      WHERE p.village_id = btrim(p_village_id)
    )
    WHEN p_village_name IS NOT NULL AND btrim(p_village_name) <> '' THEN (
      SELECT count(*)::integer
      FROM public.profiles p
      WHERE p.village IS NOT NULL
        AND lower(btrim(p.village)) = lower(btrim(p_village_name))
    )
    ELSE 0
  END;
$$;

REVOKE ALL ON FUNCTION public.get_village_members_count(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_village_members_count(text, text) TO anon, authenticated;

-- 3. Verified organizers registry (mutations exclusively via SECURITY DEFINER RPC)
CREATE TABLE IF NOT EXISTS public.verified_organizers (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_verified boolean NOT NULL DEFAULT true,
  note text CHECK (note IS NULL OR length(note) <= 300),
  verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.verified_organizers FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON public.verified_organizers FROM authenticated;
GRANT SELECT ON public.verified_organizers TO authenticated;

ALTER TABLE public.verified_organizers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users and staff can view verified organizers" ON public.verified_organizers;
CREATE POLICY "Users and staff can view verified organizers"
  ON public.verified_organizers FOR SELECT
  USING (auth.uid() = user_id OR public.is_staff());

CREATE OR REPLACE FUNCTION public.is_verified_organizer(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_user_id IS NULL THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.verified_organizers vo
      WHERE vo.user_id = p_user_id
        AND vo.is_verified = true
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.is_verified_organizer(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_verified_organizer(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.sync_verified_organizer_badge_to_profile(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_verified boolean := false;
  v_badges jsonb := '[]'::jsonb;
  v_filtered jsonb := '[]'::jsonb;
  v_next jsonb := '[]'::jsonb;
BEGIN
  SELECT vo.is_verified
    INTO v_is_verified
  FROM public.verified_organizers vo
  WHERE vo.user_id = p_user_id;

  SELECT COALESCE(p.badges, '[]'::jsonb)
    INTO v_badges
  FROM public.profiles p
  WHERE p.id = p_user_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF jsonb_typeof(v_badges) <> 'array' THEN
    v_badges := '[]'::jsonb;
  END IF;

  SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
    INTO v_filtered
  FROM jsonb_array_elements(v_badges) AS elem
  WHERE NOT (jsonb_typeof(elem) = 'object' AND elem->>'id' = 'verified_organizer');

  IF COALESCE(v_is_verified, false) THEN
    v_next := v_filtered || jsonb_build_array(
      jsonb_build_object(
        'id', 'verified_organizer',
        'name', 'Проверенный организатор',
        'icon', 'BadgeCheck',
        'desc', 'Личность и сборы организатора подтверждены командой ORAZA'
      )
    );
  ELSE
    v_next := v_filtered;
  END IF;

  UPDATE public.profiles
  SET badges = v_next
  WHERE id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_verified_organizer_badge_to_profile(uuid) FROM PUBLIC, anon, authenticated;

-- Update update_user_badges() so activity triggers preserve custom badges and re-derive both patron and verified_organizer
CREATE OR REPLACE FUNCTION public.update_user_badges(target_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_score integer := 0;
  existing_badges jsonb := '[]'::jsonb;
  preserved_badges jsonb := '[]'::jsonb;
  new_badges jsonb := '[]'::jsonb;
  v_patron_active boolean := false;
  v_patron_show boolean := false;
  v_org_verified boolean := false;
BEGIN
  SELECT COALESCE(p.trust_score, 0), COALESCE(p.badges, '[]'::jsonb)
    INTO current_score, existing_badges
  FROM public.profiles p
  WHERE p.id = target_user_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF jsonb_typeof(existing_badges) <> 'array' THEN
    existing_badges := '[]'::jsonb;
  END IF;

  SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
    INTO preserved_badges
  FROM jsonb_array_elements(existing_badges) AS elem
  WHERE NOT (
    jsonb_typeof(elem) = 'object'
    AND COALESCE(elem->>'id', '') IN ('trusted', 'helper', 'activist', 'veteran', 'patron', 'verified_organizer')
  );

  new_badges := preserved_badges;

  IF current_score >= 100 THEN
    new_badges := new_badges || jsonb_build_array(
      jsonb_build_object('id', 'trusted', 'name', 'Надёжный', 'icon', 'Shield', 'desc', 'Базовый уровень доверия')
    );
  END IF;
  IF current_score >= 500 THEN
    new_badges := new_badges || jsonb_build_array(
      jsonb_build_object('id', 'helper', 'name', 'Помощник', 'icon', 'Heart', 'desc', 'Активный участник взаимопомощи')
    );
  END IF;
  IF current_score >= 1000 THEN
    new_badges := new_badges || jsonb_build_array(
      jsonb_build_object('id', 'activist', 'name', 'Активист', 'icon', 'Star', 'desc', 'Организатор и лидер сообщества')
    );
  END IF;
  IF current_score >= 5000 THEN
    new_badges := new_badges || jsonb_build_array(
      jsonb_build_object('id', 'veteran', 'name', 'Ветеран', 'icon', 'Award', 'desc', 'Выдающийся вклад в развитие')
    );
  END IF;

  IF to_regclass('public.patron_memberships') IS NOT NULL THEN
    SELECT pm.is_active, pm.show_badge
      INTO v_patron_active, v_patron_show
    FROM public.patron_memberships pm
    WHERE pm.user_id = target_user_id;

    IF COALESCE(v_patron_active, false) AND COALESCE(v_patron_show, false) THEN
      new_badges := new_badges || jsonb_build_array(
        jsonb_build_object(
          'id', 'patron',
          'name', 'Попечитель ORAZA',
          'icon', 'Heart',
          'desc', 'Поддерживает развитие проекта ORAZA'
        )
      );
    END IF;
  END IF;

  IF to_regclass('public.verified_organizers') IS NOT NULL THEN
    SELECT vo.is_verified
      INTO v_org_verified
    FROM public.verified_organizers vo
    WHERE vo.user_id = target_user_id;

    IF COALESCE(v_org_verified, false) THEN
      new_badges := new_badges || jsonb_build_array(
        jsonb_build_object(
          'id', 'verified_organizer',
          'name', 'Проверенный организатор',
          'icon', 'BadgeCheck',
          'desc', 'Личность и сборы организатора подтверждены командой ORAZA'
        )
      );
    END IF;
  END IF;

  UPDATE public.profiles
  SET badges = new_badges
  WHERE id = target_user_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_user_verified_organizer(
  target_user_id uuid,
  p_is_verified boolean,
  p_note text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
  v_was_verified boolean := false;
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'Access denied: only staff can manage verified organizer status'
      USING ERRCODE = '42501';
  END IF;

  IF v_clean_note IS NOT NULL AND length(v_clean_note) > 300 THEN
    RAISE EXCEPTION 'Verification note must be at most 300 characters'
      USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = target_user_id) THEN
    RAISE EXCEPTION 'Target user not found'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT COALESCE(vo.is_verified, false)
    INTO v_was_verified
  FROM public.verified_organizers vo
  WHERE vo.user_id = target_user_id;

  INSERT INTO public.verified_organizers (
    user_id,
    is_verified,
    note,
    verified_by,
    verified_at,
    updated_at
  )
  VALUES (
    target_user_id,
    COALESCE(p_is_verified, false),
    CASE WHEN COALESCE(p_is_verified, false) THEN v_clean_note ELSE NULL END,
    auth.uid(),
    now(),
    now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    is_verified = COALESCE(EXCLUDED.is_verified, false),
    note = EXCLUDED.note,
    verified_by = auth.uid(),
    verified_at = CASE WHEN EXCLUDED.is_verified THEN now() ELSE public.verified_organizers.verified_at END,
    updated_at = now();

  PERFORM public.sync_verified_organizer_badge_to_profile(target_user_id);

  IF COALESCE(p_is_verified, false) AND NOT COALESCE(v_was_verified, false) AND target_user_id <> auth.uid() THEN
    INSERT INTO public.user_notifications (user_id, type, title, body, link)
    VALUES (
      target_user_id,
      'system',
      'Статус проверенного организатора',
      'Команда ORAZA подтвердила ваш статус проверенного организатора. Бейдж уже отображается в вашем профиле.',
      '/profile'
    );
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.set_user_verified_organizer(uuid, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_user_verified_organizer(uuid, boolean, text) TO authenticated;

-- 4. Add village_id and fundraiser verification columns to public.meetings and public.help_requests
ALTER TABLE public.meetings ADD COLUMN IF NOT EXISTS village_id text;
ALTER TABLE public.meetings ADD COLUMN IF NOT EXISTS fund_verified boolean NOT NULL DEFAULT false;
ALTER TABLE public.meetings ADD COLUMN IF NOT EXISTS fund_verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.meetings ADD COLUMN IF NOT EXISTS fund_verified_at timestamptz;
ALTER TABLE public.meetings ADD COLUMN IF NOT EXISTS fund_verification_note text;

ALTER TABLE public.help_requests ADD COLUMN IF NOT EXISTS village_id text;
ALTER TABLE public.help_requests ADD COLUMN IF NOT EXISTS fund_verified boolean NOT NULL DEFAULT false;
ALTER TABLE public.help_requests ADD COLUMN IF NOT EXISTS fund_verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.help_requests ADD COLUMN IF NOT EXISTS fund_verified_at timestamptz;
ALTER TABLE public.help_requests ADD COLUMN IF NOT EXISTS fund_verification_note text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'meetings_fund_verification_note_check'
      AND conrelid = 'public.meetings'::regclass
  ) THEN
    ALTER TABLE public.meetings
      ADD CONSTRAINT meetings_fund_verification_note_check
      CHECK (fund_verification_note IS NULL OR length(fund_verification_note) <= 300)
      NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'help_requests_fund_verification_note_check'
      AND conrelid = 'public.help_requests'::regclass
  ) THEN
    ALTER TABLE public.help_requests
      ADD CONSTRAINT help_requests_fund_verification_note_check
      CHECK (fund_verification_note IS NULL OR length(fund_verification_note) <= 300)
      NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_meetings_village_id
  ON public.meetings (village_id)
  WHERE village_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_meetings_fund_verified
  ON public.meetings (fund_verified)
  WHERE fund_verified = true;

CREATE INDEX IF NOT EXISTS idx_help_requests_village_id
  ON public.help_requests (village_id)
  WHERE village_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_help_requests_fund_verified
  ON public.help_requests (fund_verified)
  WHERE fund_verified = true;

-- Anti-fraud triggers: protect verification fields and auto-reset verification on payment URL changes
CREATE OR REPLACE FUNCTION public.guard_meeting_fund_verification()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') AND NOT public.is_staff() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.fund_verified = true
         OR NEW.fund_verified_by IS NOT NULL
         OR NEW.fund_verified_at IS NOT NULL
         OR NEW.fund_verification_note IS NOT NULL THEN
        RAISE EXCEPTION 'Forbidden: only staff can set fund verification'
          USING ERRCODE = '42501';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.fund_verified IS DISTINCT FROM OLD.fund_verified
         OR NEW.fund_verified_by IS DISTINCT FROM OLD.fund_verified_by
         OR NEW.fund_verified_at IS DISTINCT FROM OLD.fund_verified_at
         OR NEW.fund_verification_note IS DISTINCT FROM OLD.fund_verification_note THEN
        RAISE EXCEPTION 'Forbidden: only staff can modify fund verification'
          USING ERRCODE = '42501';
      END IF;

      IF OLD.fund_verified = true
         AND NEW.fund_cloudtips_url IS DISTINCT FROM OLD.fund_cloudtips_url THEN
        NEW.fund_verified := false;
        NEW.fund_verified_by := NULL;
        NEW.fund_verified_at := NULL;
        NEW.fund_verification_note := NULL;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_guard_meeting_fund_verification ON public.meetings;
CREATE TRIGGER tr_guard_meeting_fund_verification
  BEFORE INSERT OR UPDATE ON public.meetings
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_meeting_fund_verification();

CREATE OR REPLACE FUNCTION public.guard_help_request_fund_verification()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') AND NOT public.is_staff() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.fund_verified = true
         OR NEW.fund_verified_by IS NOT NULL
         OR NEW.fund_verified_at IS NOT NULL
         OR NEW.fund_verification_note IS NOT NULL THEN
        RAISE EXCEPTION 'Forbidden: only staff can set fund verification'
          USING ERRCODE = '42501';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.fund_verified IS DISTINCT FROM OLD.fund_verified
         OR NEW.fund_verified_by IS DISTINCT FROM OLD.fund_verified_by
         OR NEW.fund_verified_at IS DISTINCT FROM OLD.fund_verified_at
         OR NEW.fund_verification_note IS DISTINCT FROM OLD.fund_verification_note THEN
        RAISE EXCEPTION 'Forbidden: only staff can modify fund verification'
          USING ERRCODE = '42501';
      END IF;

      IF OLD.fund_verified = true
         AND NEW.cloudtips_url IS DISTINCT FROM OLD.cloudtips_url THEN
        NEW.fund_verified := false;
        NEW.fund_verified_by := NULL;
        NEW.fund_verified_at := NULL;
        NEW.fund_verification_note := NULL;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_guard_help_request_fund_verification ON public.help_requests;
CREATE TRIGGER tr_guard_help_request_fund_verification
  BEFORE INSERT OR UPDATE ON public.help_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_help_request_fund_verification();

-- Staff RPCs for fundraiser verification
CREATE OR REPLACE FUNCTION public.set_meeting_fund_verification(
  p_meeting_id uuid,
  p_verified boolean,
  p_note text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
  v_author_id uuid;
  v_village text;
  v_was_verified boolean := false;
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'Access denied: only staff can verify meeting fundraisers'
      USING ERRCODE = '42501';
  END IF;

  IF v_clean_note IS NOT NULL AND length(v_clean_note) > 300 THEN
    RAISE EXCEPTION 'Verification note must be at most 300 characters'
      USING ERRCODE = '22023';
  END IF;

  SELECT m.author_id, m.village, COALESCE(m.fund_verified, false)
    INTO v_author_id, v_village, v_was_verified
  FROM public.meetings m
  WHERE m.id = p_meeting_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Meeting not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF COALESCE(p_verified, false) THEN
    UPDATE public.meetings
    SET fund_verified = true,
        fund_verified_by = auth.uid(),
        fund_verified_at = now(),
        fund_verification_note = v_clean_note
    WHERE id = p_meeting_id;

    IF v_author_id IS NOT NULL AND NOT v_was_verified AND v_author_id <> auth.uid() THEN
      INSERT INTO public.user_notifications (user_id, type, title, body, link)
      VALUES (
        v_author_id,
        'system',
        'Сбор встречи проверен',
        'Команда ORAZA подтвердила сбор для встречи «' || COALESCE(v_village, '') || '».',
        '/meetings/' || p_meeting_id
      );
    END IF;
  ELSE
    UPDATE public.meetings
    SET fund_verified = false,
        fund_verified_by = NULL,
        fund_verified_at = NULL,
        fund_verification_note = NULL
    WHERE id = p_meeting_id;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.set_meeting_fund_verification(uuid, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_meeting_fund_verification(uuid, boolean, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_help_request_fund_verification(
  p_request_id uuid,
  p_verified boolean,
  p_note text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
  v_author_id uuid;
  v_title text;
  v_was_verified boolean := false;
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'Access denied: only staff can verify help request fundraisers'
      USING ERRCODE = '42501';
  END IF;

  IF v_clean_note IS NOT NULL AND length(v_clean_note) > 300 THEN
    RAISE EXCEPTION 'Verification note must be at most 300 characters'
      USING ERRCODE = '22023';
  END IF;

  SELECT hr.author_id, hr.title, COALESCE(hr.fund_verified, false)
    INTO v_author_id, v_title, v_was_verified
  FROM public.help_requests hr
  WHERE hr.id = p_request_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Help request not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF COALESCE(p_verified, false) THEN
    UPDATE public.help_requests
    SET fund_verified = true,
        fund_verified_by = auth.uid(),
        fund_verified_at = now(),
        fund_verification_note = v_clean_note
    WHERE id = p_request_id;

    IF v_author_id IS NOT NULL AND NOT v_was_verified AND v_author_id <> auth.uid() THEN
      INSERT INTO public.user_notifications (user_id, type, title, body, link)
      VALUES (
        v_author_id,
        'system',
        'Сбор в Ярдым проверен',
        'Команда ORAZA подтвердила сбор по обращению «' || COALESCE(v_title, '') || '».',
        '/yardym/' || p_request_id
      );
    END IF;
  ELSE
    UPDATE public.help_requests
    SET fund_verified = false,
        fund_verified_by = NULL,
        fund_verified_at = NULL,
        fund_verification_note = NULL
    WHERE id = p_request_id;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.set_help_request_fund_verification(uuid, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_help_request_fund_verification(uuid, boolean, text) TO authenticated;

-- 5. Fundraiser photo reports table + limit/integrity triggers + RLS
CREATE TABLE IF NOT EXISTS public.fund_photo_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type text NOT NULL CHECK (target_type IN ('meeting', 'help_request')),
  target_id uuid NOT NULL,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  storage_path text NOT NULL CHECK (length(btrim(storage_path)) > 0 AND length(storage_path) <= 500),
  image_url text NOT NULL CHECK (image_url ~ '^https://[^[:space:]]+$' AND length(image_url) <= 1000),
  caption text NOT NULL DEFAULT '' CHECK (length(caption) <= 300),
  amount_rub integer CHECK (amount_rub IS NULL OR (amount_rub >= 0 AND amount_rub <= 100000000)),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fund_photo_reports_target
  ON public.fund_photo_reports (target_type, target_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.guard_fund_photo_report_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_exists boolean := false;
  v_count integer := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(NEW.target_type || ':' || NEW.target_id::text));

  IF NEW.target_type = 'meeting' THEN
    SELECT EXISTS (SELECT 1 FROM public.meetings WHERE id = NEW.target_id) INTO v_exists;
  ELSIF NEW.target_type = 'help_request' THEN
    SELECT EXISTS (SELECT 1 FROM public.help_requests WHERE id = NEW.target_id) INTO v_exists;
  END IF;

  IF NOT v_exists THEN
    RAISE EXCEPTION 'Target fundraiser not found'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT count(*)::integer
    INTO v_count
  FROM public.fund_photo_reports
  WHERE target_type = NEW.target_type
    AND target_id = NEW.target_id;

  IF v_count >= 6 THEN
    RAISE EXCEPTION 'Maximum 6 photo reports allowed per fundraiser'
      USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_guard_fund_photo_report_limit ON public.fund_photo_reports;
CREATE TRIGGER tr_guard_fund_photo_report_limit
  BEFORE INSERT ON public.fund_photo_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_fund_photo_report_limit();

CREATE OR REPLACE FUNCTION public.guard_fund_photo_report_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.target_type IS DISTINCT FROM OLD.target_type
     OR NEW.target_id IS DISTINCT FROM OLD.target_id
     OR NEW.author_id IS DISTINCT FROM OLD.author_id
     OR NEW.storage_path IS DISTINCT FROM OLD.storage_path
     OR NEW.image_url IS DISTINCT FROM OLD.image_url THEN
    RAISE EXCEPTION 'Forbidden: immutable photo report fields cannot be changed'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_guard_fund_photo_report_update ON public.fund_photo_reports;
CREATE TRIGGER tr_guard_fund_photo_report_update
  BEFORE UPDATE ON public.fund_photo_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_fund_photo_report_update();

REVOKE ALL ON public.fund_photo_reports FROM PUBLIC;
GRANT SELECT ON public.fund_photo_reports TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.fund_photo_reports TO authenticated;

ALTER TABLE public.fund_photo_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "View fund photo reports for visible targets" ON public.fund_photo_reports;
CREATE POLICY "View fund photo reports for visible targets"
  ON public.fund_photo_reports FOR SELECT
  USING (
    public.is_staff()
    OR (target_type = 'meeting' AND EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = target_id))
    OR (target_type = 'help_request' AND EXISTS (SELECT 1 FROM public.help_requests hr WHERE hr.id = target_id))
  );

DROP POLICY IF EXISTS "Authors and staff can insert fund photo reports" ON public.fund_photo_reports;
CREATE POLICY "Authors and staff can insert fund photo reports"
  ON public.fund_photo_reports FOR INSERT
  WITH CHECK (
    auth.uid() = author_id
    AND storage_path LIKE (auth.uid()::text || '/' || target_type || '/' || target_id::text || '/%')
    AND (
      public.is_staff()
      OR (target_type = 'meeting' AND EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = target_id AND m.author_id = auth.uid()))
      OR (target_type = 'help_request' AND EXISTS (SELECT 1 FROM public.help_requests hr WHERE hr.id = target_id AND hr.author_id = auth.uid()))
    )
  );

CREATE OR REPLACE FUNCTION public.cleanup_fund_photo_reports_on_target_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.fund_photo_reports
  WHERE target_type = TG_ARGV[0]
    AND target_id = OLD.id;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS tr_cleanup_meeting_fund_photo_reports ON public.meetings;
CREATE TRIGGER tr_cleanup_meeting_fund_photo_reports
  AFTER DELETE ON public.meetings
  FOR EACH ROW
  EXECUTE FUNCTION public.cleanup_fund_photo_reports_on_target_delete('meeting');

DROP TRIGGER IF EXISTS tr_cleanup_help_request_fund_photo_reports ON public.help_requests;
CREATE TRIGGER tr_cleanup_help_request_fund_photo_reports
  AFTER DELETE ON public.help_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.cleanup_fund_photo_reports_on_target_delete('help_request');

DROP POLICY IF EXISTS "Authors and staff can update fund photo reports" ON public.fund_photo_reports;
CREATE POLICY "Authors and staff can update fund photo reports"
  ON public.fund_photo_reports FOR UPDATE
  USING (auth.uid() = author_id OR public.is_staff())
  WITH CHECK (auth.uid() = author_id OR public.is_staff());

DROP POLICY IF EXISTS "Authors and staff can delete fund photo reports" ON public.fund_photo_reports;
CREATE POLICY "Authors and staff can delete fund photo reports"
  ON public.fund_photo_reports FOR DELETE
  USING (auth.uid() = author_id OR public.is_staff());

-- 6. Supabase Storage bucket for fundraiser photo reports (JPG/PNG/WebP up to 3 MB)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('fund-reports', 'fund-reports', true, 3145728, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 3145728,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "Public read fund reports" ON storage.objects;
CREATE POLICY "Public read fund reports"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'fund-reports');

DROP POLICY IF EXISTS "Users upload own fund reports" ON storage.objects;
CREATE POLICY "Users upload own fund reports"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'fund-reports'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Owners and staff delete fund reports" ON storage.objects;
CREATE POLICY "Owners and staff delete fund reports"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'fund-reports'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_staff()
    )
  );

-- 7. Recreate views with photo_reports_count and organizer_verified
DROP VIEW IF EXISTS public.help_requests_with_count;
CREATE VIEW public.help_requests_with_count
WITH (security_invoker = on) AS
SELECT
  hr.*,
  COUNT(r.id) AS responses_count,
  (SELECT COUNT(*)::integer FROM public.fund_photo_reports fpr WHERE fpr.target_type = 'help_request' AND fpr.target_id = hr.id) AS photo_reports_count,
  public.is_verified_organizer(hr.author_id) AS organizer_verified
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
  END AS fund_progress,
  (SELECT COUNT(*)::integer FROM public.fund_photo_reports fpr WHERE fpr.target_type = 'meeting' AND fpr.target_id = m.id) AS photo_reports_count,
  public.is_verified_organizer(m.author_id) AS organizer_verified
FROM public.meetings m
LEFT JOIN public.meeting_attendees ma ON ma.meeting_id = m.id
LEFT JOIN public.meeting_subscriptions ms ON ms.meeting_id = m.id
GROUP BY m.id;

GRANT SELECT ON public.meetings_with_stats TO anon, authenticated;

-- 8. Reload PostgREST schema and config cache
NOTIFY pgrst, 'reload schema';
NOTIFY pgrst, 'reload config';

-- Rollback:
-- DROP POLICY IF EXISTS "Owners and staff delete fund reports" ON storage.objects;
-- DROP POLICY IF EXISTS "Users upload own fund reports" ON storage.objects;
-- DROP POLICY IF EXISTS "Public read fund reports" ON storage.objects;
-- (Note: delete objects from bucket 'fund-reports' before removing the bucket row if needed.)
-- DROP TRIGGER IF EXISTS tr_cleanup_help_request_fund_photo_reports ON public.help_requests;
-- DROP TRIGGER IF EXISTS tr_cleanup_meeting_fund_photo_reports ON public.meetings;
-- DROP FUNCTION IF EXISTS public.cleanup_fund_photo_reports_on_target_delete();
-- DROP TABLE IF EXISTS public.fund_photo_reports;
-- DROP FUNCTION IF EXISTS public.guard_fund_photo_report_update();
-- DROP FUNCTION IF EXISTS public.guard_fund_photo_report_limit();
-- DROP FUNCTION IF EXISTS public.set_help_request_fund_verification(uuid, boolean, text);
-- DROP FUNCTION IF EXISTS public.set_meeting_fund_verification(uuid, boolean, text);
-- DROP TRIGGER IF EXISTS tr_guard_help_request_fund_verification ON public.help_requests;
-- DROP FUNCTION IF EXISTS public.guard_help_request_fund_verification();
-- DROP TRIGGER IF EXISTS tr_guard_meeting_fund_verification ON public.meetings;
-- DROP FUNCTION IF EXISTS public.guard_meeting_fund_verification();
-- DROP FUNCTION IF EXISTS public.set_user_verified_organizer(uuid, boolean, text);
-- DROP FUNCTION IF EXISTS public.sync_verified_organizer_badge_to_profile(uuid);
-- DROP FUNCTION IF EXISTS public.is_verified_organizer(uuid);
-- DROP TABLE IF EXISTS public.verified_organizers;
-- DROP FUNCTION IF EXISTS public.get_village_members_count(text, text);
-- DROP FUNCTION IF EXISTS public.get_village_counts();
-- ALTER TABLE public.meetings DROP COLUMN IF EXISTS village_id, DROP COLUMN IF EXISTS fund_verified, DROP COLUMN IF EXISTS fund_verified_by, DROP COLUMN IF EXISTS fund_verified_at, DROP COLUMN IF EXISTS fund_verification_note;
-- ALTER TABLE public.help_requests DROP COLUMN IF EXISTS village_id, DROP COLUMN IF EXISTS fund_verified, DROP COLUMN IF EXISTS fund_verified_by, DROP COLUMN IF EXISTS fund_verified_at, DROP COLUMN IF EXISTS fund_verification_note;
-- (Restore previous views from 20261222_db_access_hardening.sql and update_user_badges from 20261224_preserve_patron_badge_and_crh_langs.sql.)
