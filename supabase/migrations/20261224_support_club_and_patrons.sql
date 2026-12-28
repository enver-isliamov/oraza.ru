-- PUB-09 Support club configuration, quarterly reports, patron memberships, and PR #21 username index fix.
-- Idempotent migration: safe to re-run on live database.

-- 1. PR #21 review fix: check specifically for a case-insensitive unique index on lower(username)
DO $$
DECLARE
  has_lower_unique_username boolean;
  has_duplicates boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM pg_index i
    JOIN pg_class c ON c.oid = i.indrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'profiles'
      AND i.indisunique
      AND pg_get_indexdef(i.indexrelid) ~* 'lower\(\(?username\)?\)'
  ) INTO has_lower_unique_username;

  IF NOT has_lower_unique_username THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE username IS NOT NULL
      GROUP BY lower(username)
      HAVING count(*) > 1
    ) INTO has_duplicates;

    IF NOT has_duplicates THEN
      CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_uidx
        ON public.profiles (lower(username))
        WHERE username IS NOT NULL;
    END IF;
  END IF;
END $$;

-- 2. Seed initial support_config in public.app_settings
INSERT INTO public.app_settings (key, value)
VALUES (
  'support_config',
  jsonb_build_object(
    'monthlyGoalRub', 15000,
    'currentMonthRub', 0,
    'currentMonthLabel', 'Декабрь 2026',
    'activePatronsCount', 0,
    'oneTimeUrl', 'https://pay.cloudtips.ru/p/8a27e9ab',
    'recurringUrl', '',
    'diasporaUrl', '',
    'presetAmounts', jsonb_build_array(150, 300, 500, 1000),
    'budgetItems', jsonb_build_array(
      jsonb_build_object(
        'id', 'infra',
        'title', 'Инфраструктура, хостинг, БД и домен',
        'title_crh', 'İnfrastruktura, hosting, baza ve domen',
        'amountRub', 5000
      ),
      jsonb_build_object(
        'id', 'bot_push',
        'title', 'Telegram-бот, push-уведомления и поддержка',
        'title_crh', 'Telegram-bot, push-bildirüvler ve destek',
        'amountRub', 4000
      ),
      jsonb_build_object(
        'id', 'content',
        'title', 'Контент, вычитка текстов и дизайн',
        'title_crh', 'Kontent, metin teshiri ve dizayn',
        'amountRub', 6000
      )
    )
  )
)
ON CONFLICT (key) DO NOTHING;

-- 3. Quarterly transparency reports
CREATE TABLE IF NOT EXISTS public.support_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_code text NOT NULL UNIQUE CHECK (period_code ~ '^[0-9]{4}-Q[1-4]$'),
  title text NOT NULL,
  title_crh text,
  summary text NOT NULL DEFAULT '',
  summary_crh text,
  collected_rub integer NOT NULL DEFAULT 0 CHECK (collected_rub >= 0),
  spent_rub integer NOT NULL DEFAULT 0 CHECK (spent_rub >= 0),
  breakdown jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(breakdown) = 'array'),
  proof_url text,
  is_published boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT support_reports_proof_url_check CHECK (
    proof_url IS NULL
    OR btrim(proof_url) = ''
    OR (
      length(proof_url) <= 500
      AND proof_url ~ '^https://[A-Za-z0-9.-]+(/[^[:space:]]*)?$'
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_support_reports_published
  ON public.support_reports (is_published, period_code DESC);

REVOKE ALL ON public.support_reports FROM PUBLIC;
GRANT SELECT ON public.support_reports TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.support_reports TO authenticated;

ALTER TABLE public.support_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Published support reports are viewable by everyone" ON public.support_reports;
CREATE POLICY "Published support reports are viewable by everyone"
  ON public.support_reports FOR SELECT
  USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "Admins can insert support reports" ON public.support_reports;
CREATE POLICY "Admins can insert support reports"
  ON public.support_reports FOR INSERT
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update support reports" ON public.support_reports;
CREATE POLICY "Admins can update support reports"
  ON public.support_reports FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete support reports" ON public.support_reports;
CREATE POLICY "Admins can delete support reports"
  ON public.support_reports FOR DELETE
  USING (public.is_admin());

-- 4. Private patron memberships (mutations exclusively via SECURITY DEFINER RPCs)
CREATE TABLE IF NOT EXISTS public.patron_memberships (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_active boolean NOT NULL DEFAULT true,
  show_badge boolean NOT NULL DEFAULT true,
  tier_rub integer CHECK (tier_rub IS NULL OR (tier_rub >= 50 AND tier_rub <= 1000000)),
  granted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.patron_memberships FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON public.patron_memberships FROM authenticated;
GRANT SELECT ON public.patron_memberships TO authenticated;

ALTER TABLE public.patron_memberships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users and admins can view patron memberships" ON public.patron_memberships;
CREATE POLICY "Users and admins can view patron memberships"
  ON public.patron_memberships FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

-- 5. Internal helper to synchronize public patron badge on public.profiles.badges
CREATE OR REPLACE FUNCTION public.sync_patron_badge_to_profile(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_active boolean := false;
  v_show_badge boolean := false;
  v_badges jsonb := '[]'::jsonb;
  v_filtered jsonb := '[]'::jsonb;
  v_next jsonb := '[]'::jsonb;
BEGIN
  SELECT pm.is_active, pm.show_badge
    INTO v_is_active, v_show_badge
  FROM public.patron_memberships pm
  WHERE pm.user_id = p_user_id;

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
  WHERE NOT (jsonb_typeof(elem) = 'object' AND elem->>'id' = 'patron');

  IF COALESCE(v_is_active, false) AND COALESCE(v_show_badge, false) THEN
    v_next := v_filtered || jsonb_build_array(
      jsonb_build_object(
        'id', 'patron',
        'name', 'Попечитель ORAZA',
        'icon', 'Heart',
        'desc', 'Поддерживает развитие проекта ORAZA'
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

REVOKE ALL ON FUNCTION public.sync_patron_badge_to_profile(uuid) FROM PUBLIC, anon, authenticated;

-- 6. Admin RPC: grant/revoke patron status (preserves user's show_badge preference)
CREATE OR REPLACE FUNCTION public.set_user_patron_status(
  target_user_id uuid,
  p_is_active boolean,
  p_tier_rub integer DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied: only administrators can manage patron status'
      USING ERRCODE = '42501';
  END IF;

  IF p_tier_rub IS NOT NULL AND (p_tier_rub < 50 OR p_tier_rub > 1000000) THEN
    RAISE EXCEPTION 'Invalid patron tier amount: %', p_tier_rub
      USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = target_user_id) THEN
    RAISE EXCEPTION 'Target user not found'
      USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.patron_memberships (
    user_id,
    is_active,
    show_badge,
    tier_rub,
    granted_by,
    granted_at,
    updated_at
  )
  VALUES (
    target_user_id,
    COALESCE(p_is_active, false),
    true,
    p_tier_rub,
    auth.uid(),
    now(),
    now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    is_active = COALESCE(EXCLUDED.is_active, false),
    tier_rub = EXCLUDED.tier_rub,
    granted_by = auth.uid(),
    updated_at = now();

  PERFORM public.sync_patron_badge_to_profile(target_user_id);

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.set_user_patron_status(uuid, boolean, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_user_patron_status(uuid, boolean, integer) TO authenticated;

-- 7. User RPC: toggle visibility of own patron badge (anonymous sadaqa option)
CREATE OR REPLACE FUNCTION public.set_own_patron_badge_visibility(p_show_badge boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.patron_memberships
  SET show_badge = COALESCE(p_show_badge, false),
      updated_at = now()
  WHERE user_id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Patron membership not found'
      USING ERRCODE = 'P0002';
  END IF;

  PERFORM public.sync_patron_badge_to_profile(v_uid);

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.set_own_patron_badge_visibility(boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_own_patron_badge_visibility(boolean) TO authenticated;

-- 8. Public aggregate count without exposing any personal data
CREATE OR REPLACE FUNCTION public.get_active_patrons_count()
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::integer
  FROM public.patron_memberships
  WHERE is_active = true;
$$;

REVOKE ALL ON FUNCTION public.get_active_patrons_count() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_active_patrons_count() TO anon, authenticated;

-- 9. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';

-- Rollback:
-- DROP FUNCTION IF EXISTS public.get_active_patrons_count();
-- DROP FUNCTION IF EXISTS public.set_own_patron_badge_visibility(boolean);
-- DROP FUNCTION IF EXISTS public.set_user_patron_status(uuid, boolean, integer);
-- DROP FUNCTION IF EXISTS public.sync_patron_badge_to_profile(uuid);
-- DROP TABLE IF EXISTS public.patron_memberships;
-- DROP TABLE IF EXISTS public.support_reports;
-- DELETE FROM public.app_settings WHERE key = 'support_config';
