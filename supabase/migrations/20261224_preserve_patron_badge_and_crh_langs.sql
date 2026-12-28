-- PR #23 review fix: preserve patron badge (and custom badges) during update_user_badges()
-- PUB-12: allow BCP-47 language codes ('ru', 'crh', 'crh-Cyrl', 'crh-Latn') on public.profiles
-- Idempotent migration: safe to re-run on live database.

-- 1. Preserve patron badge and custom badges when activity triggers call update_user_badges()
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

  -- Preserve any non-managed/custom badges while dropping recalculated activity IDs and patron (re-derived below)
  SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
    INTO preserved_badges
  FROM jsonb_array_elements(existing_badges) AS elem
  WHERE NOT (
    jsonb_typeof(elem) = 'object'
    AND COALESCE(elem->>'id', '') IN ('trusted', 'helper', 'activist', 'veteran', 'patron')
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

  -- Re-derive patron badge directly from public.patron_memberships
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

  UPDATE public.profiles
  SET badges = new_badges
  WHERE id = target_user_id;
END;
$$;

-- Re-sync patron badges for all existing memberships
DO $$
DECLARE
  r record;
BEGIN
  IF to_regclass('public.patron_memberships') IS NOT NULL THEN
    FOR r IN SELECT user_id FROM public.patron_memberships LOOP
      PERFORM public.sync_patron_badge_to_profile(r.user_id);
    END LOOP;
  END IF;
END $$;

-- 2. Add NOT VALID check constraint for profiles.language supporting 3 modes + legacy 'crh'
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_language_check'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_language_check
      CHECK (language IS NULL OR language IN ('ru', 'crh', 'crh-Cyrl', 'crh-Latn'))
      NOT VALID;
  END IF;
END $$;

-- 3. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';

-- Rollback:
-- ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_language_check;
-- (Restoring the previous update_user_badges requires re-running its original definition from 20260327_init.sql.)
