-- PUB-25: Verified support donations ledger (private, admin-reconciled, no trust_score bonus, no public ruble totals).
-- PUB-28: Founder badge (is_founder) on community_masters with server-side moderation guard.
-- Idempotent migration: sorts strictly after 20261231_bugfix_rituals_and_audit.sql.

-- ============================================================
-- 1. Private table public.support_donations
-- ============================================================
CREATE TABLE IF NOT EXISTS public.support_donations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  provider text NOT NULL DEFAULT 'cloudtips'
    CHECK (provider IN ('cloudtips', 'yookassa', 'cloudpayments', 'sbp', 'manual')),
  provider_tx_id text NOT NULL UNIQUE CHECK (char_length(btrim(provider_tx_id)) BETWEEN 1 AND 160),
  donor_code text,
  amount_rub integer NOT NULL CHECK (amount_rub >= 1 AND amount_rub <= 10000000),
  status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'refunded')),
  donated_at timestamptz NOT NULL DEFAULT now(),
  note text,
  recorded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_donations_user_status
  ON public.support_donations (user_id, status, donated_at DESC);

REVOKE ALL ON public.support_donations FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON public.support_donations FROM authenticated;
GRANT SELECT ON public.support_donations TO authenticated;

ALTER TABLE public.support_donations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users and admins can view support donations" ON public.support_donations;
CREATE POLICY "Users and admins can view support donations"
  ON public.support_donations FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

-- ============================================================
-- 2. Sync patron badge + confirmed count (never touches trust_score or exposes rubles)
-- ============================================================
CREATE OR REPLACE FUNCTION public.sync_patron_badge_to_profile(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_active boolean := false;
  v_show_badge boolean := true;
  v_has_membership boolean := false;
  v_confirmed_count integer := 0;
  v_badges jsonb := '[]'::jsonb;
  v_filtered jsonb := '[]'::jsonb;
  v_next jsonb := '[]'::jsonb;
  v_patron_obj jsonb;
BEGIN
  SELECT pm.is_active, pm.show_badge
    INTO v_is_active, v_show_badge
  FROM public.patron_memberships pm
  WHERE pm.user_id = p_user_id;

  IF FOUND THEN
    v_has_membership := true;
  ELSE
    v_is_active := false;
    v_show_badge := true;
  END IF;

  SELECT count(*)::integer
    INTO v_confirmed_count
  FROM public.support_donations sd
  WHERE sd.user_id = p_user_id
    AND sd.status = 'confirmed';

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

  IF COALESCE(v_show_badge, true) AND (COALESCE(v_is_active, false) OR COALESCE(v_confirmed_count, 0) > 0) THEN
    v_patron_obj := jsonb_build_object(
      'id', 'patron',
      'name', 'Попечитель ORAZA',
      'icon', 'Heart',
      'desc', 'Поддерживает развитие проекта ORAZA'
    );
    IF COALESCE(v_confirmed_count, 0) > 0 THEN
      v_patron_obj := v_patron_obj || jsonb_build_object('count', v_confirmed_count);
    END IF;
    v_next := v_filtered || jsonb_build_array(v_patron_obj);
  ELSE
    v_next := v_filtered;
  END IF;

  -- Preserve visibility row logic unused variable guard
  IF v_has_membership OR v_confirmed_count >= 0 THEN
    UPDATE public.profiles
    SET badges = v_next
    WHERE id = p_user_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_patron_badge_to_profile(uuid) FROM PUBLIC, anon, authenticated;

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
  v_patron_show boolean := true;
  v_confirmed_count integer := 0;
  v_patron_obj jsonb;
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

  SELECT pm.is_active, pm.show_badge
    INTO v_patron_active, v_patron_show
  FROM public.patron_memberships pm
  WHERE pm.user_id = target_user_id;

  IF NOT FOUND THEN
    v_patron_active := false;
    v_patron_show := true;
  END IF;

  SELECT count(*)::integer
    INTO v_confirmed_count
  FROM public.support_donations sd
  WHERE sd.user_id = target_user_id
    AND sd.status = 'confirmed';

  IF COALESCE(v_patron_show, true) AND (COALESCE(v_patron_active, false) OR COALESCE(v_confirmed_count, 0) > 0) THEN
    v_patron_obj := jsonb_build_object(
      'id', 'patron',
      'name', 'Попечитель ORAZA',
      'icon', 'Heart',
      'desc', 'Поддерживает развитие проекта ORAZA'
    );
    IF COALESCE(v_confirmed_count, 0) > 0 THEN
      v_patron_obj := v_patron_obj || jsonb_build_object('count', v_confirmed_count);
    END IF;
    new_badges := new_badges || jsonb_build_array(v_patron_obj);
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

REVOKE ALL ON FUNCTION public.update_user_badges(uuid) FROM PUBLIC, anon, authenticated;

-- Allow any authenticated user to toggle anonymous sadaqa preference before or after confirmation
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

  INSERT INTO public.patron_memberships (user_id, is_active, show_badge, updated_at)
  VALUES (v_uid, false, COALESCE(p_show_badge, false), now())
  ON CONFLICT (user_id) DO UPDATE SET
    show_badge = COALESCE(p_show_badge, false),
    updated_at = now();

  PERFORM public.sync_patron_badge_to_profile(v_uid);
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.set_own_patron_badge_visibility(boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_own_patron_badge_visibility(boolean) TO authenticated;

-- Own support stats RPC (authenticated user sees only own stats & donor code)
CREATE OR REPLACE FUNCTION public.get_own_support_stats()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_confirmed_count integer := 0;
  v_is_patron boolean := false;
  v_show_badge boolean := true;
  v_tier_rub integer := NULL;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  SELECT count(*)::integer
    INTO v_confirmed_count
  FROM public.support_donations sd
  WHERE sd.user_id = v_uid
    AND sd.status = 'confirmed';

  SELECT pm.is_active, pm.show_badge, pm.tier_rub
    INTO v_is_patron, v_show_badge, v_tier_rub
  FROM public.patron_memberships pm
  WHERE pm.user_id = v_uid;

  IF NOT FOUND THEN
    v_is_patron := false;
    v_show_badge := true;
    v_tier_rub := NULL;
  END IF;

  RETURN jsonb_build_object(
    'confirmed_count', COALESCE(v_confirmed_count, 0),
    'is_patron', COALESCE(v_is_patron, false),
    'show_badge', COALESCE(v_show_badge, true),
    'tier_rub', v_tier_rub,
    'donor_code', 'ORAZA-' || upper(substr(replace(v_uid::text, '-', ''), 1, 6))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_own_support_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_own_support_stats() TO authenticated;

-- Admin lookup by ORAZA-XXXXXX donor code (or full UUID)
CREATE OR REPLACE FUNCTION public.find_user_by_donor_code(p_code text)
RETURNS TABLE (
  id uuid,
  name text,
  username text,
  donor_code text,
  confirmed_count integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean text := upper(btrim(COALESCE(p_code, '')));
  v_hex text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied: only administrators can look up donor codes'
      USING ERRCODE = '42501';
  END IF;

  IF v_clean = '' THEN
    RETURN;
  END IF;

  IF v_clean ~ '^ORAZA-[0-9A-F]{6}$' THEN
    v_hex := substr(v_clean, 7);
    RETURN QUERY
      SELECT
        p.id,
        p.name,
        p.username,
        ('ORAZA-' || upper(substr(replace(p.id::text, '-', ''), 1, 6)))::text AS donor_code,
        (
          SELECT count(*)::integer
          FROM public.support_donations sd
          WHERE sd.user_id = p.id AND sd.status = 'confirmed'
        ) AS confirmed_count
      FROM public.profiles p
      WHERE upper(substr(replace(p.id::text, '-', ''), 1, 6)) = v_hex
      LIMIT 5;
    RETURN;
  END IF;

  IF v_clean ~ '^[0-9A-F]{6}$' THEN
    RETURN QUERY
      SELECT
        p.id,
        p.name,
        p.username,
        ('ORAZA-' || upper(substr(replace(p.id::text, '-', ''), 1, 6)))::text AS donor_code,
        (
          SELECT count(*)::integer
          FROM public.support_donations sd
          WHERE sd.user_id = p.id AND sd.status = 'confirmed'
        ) AS confirmed_count
      FROM public.profiles p
      WHERE upper(substr(replace(p.id::text, '-', ''), 1, 6)) = v_clean
      LIMIT 5;
    RETURN;
  END IF;

  IF v_clean ~ '^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$' THEN
    RETURN QUERY
      SELECT
        p.id,
        p.name,
        p.username,
        ('ORAZA-' || upper(substr(replace(p.id::text, '-', ''), 1, 6)))::text AS donor_code,
        (
          SELECT count(*)::integer
          FROM public.support_donations sd
          WHERE sd.user_id = p.id AND sd.status = 'confirmed'
        ) AS confirmed_count
      FROM public.profiles p
      WHERE p.id = v_clean::uuid
      LIMIT 1;
    RETURN;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.find_user_by_donor_code(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_user_by_donor_code(text) TO authenticated;

-- Admin RPC: record a verified bank/provider donation transaction
CREATE OR REPLACE FUNCTION public.record_support_donation(
  p_user_id uuid,
  p_provider_tx_id text,
  p_amount_rub integer,
  p_provider text DEFAULT 'cloudtips',
  p_donated_at timestamptz DEFAULT now(),
  p_note text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx_id text := btrim(COALESCE(p_provider_tx_id, ''));
  v_provider text := lower(btrim(COALESCE(p_provider, 'cloudtips')));
  v_note text := NULLIF(left(btrim(COALESCE(p_note, '')), 300), '');
  v_donor_code text;
  v_id uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied: only administrators can record support donations'
      USING ERRCODE = '42501';
  END IF;

  IF v_tx_id = '' OR char_length(v_tx_id) > 160 THEN
    RAISE EXCEPTION 'Invalid provider_tx_id'
      USING ERRCODE = '22023';
  END IF;

  IF v_provider NOT IN ('cloudtips', 'yookassa', 'cloudpayments', 'sbp', 'manual') THEN
    RAISE EXCEPTION 'Invalid provider: %', v_provider
      USING ERRCODE = '22023';
  END IF;

  IF p_amount_rub IS NULL OR p_amount_rub < 1 OR p_amount_rub > 10000000 THEN
    RAISE EXCEPTION 'Invalid donation amount: %', p_amount_rub
      USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'Target user not found'
      USING ERRCODE = 'P0002';
  END IF;

  v_donor_code := 'ORAZA-' || upper(substr(replace(p_user_id::text, '-', ''), 1, 6));

  INSERT INTO public.support_donations (
    user_id,
    provider,
    provider_tx_id,
    donor_code,
    amount_rub,
    status,
    donated_at,
    note,
    recorded_by
  )
  VALUES (
    p_user_id,
    v_provider,
    v_tx_id,
    v_donor_code,
    p_amount_rub,
    'confirmed',
    COALESCE(p_donated_at, now()),
    v_note,
    auth.uid()
  )
  RETURNING id INTO v_id;

  -- Ensure a visibility preference row exists without forcing active recurring patron flag
  INSERT INTO public.patron_memberships (user_id, is_active, show_badge, updated_at)
  VALUES (p_user_id, false, true, now())
  ON CONFLICT (user_id) DO NOTHING;

  PERFORM public.sync_patron_badge_to_profile(p_user_id);

  INSERT INTO public.audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    'record_support_donation',
    'support_donations',
    v_id::text,
    jsonb_build_object('provider', v_provider, 'user_id', p_user_id, 'amount_rub', p_amount_rub)
  );

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_support_donation(uuid, text, integer, text, timestamptz, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_support_donation(uuid, text, integer, text, timestamptz, text) TO authenticated;

-- Admin RPC: toggle donation status between confirmed and refunded
CREATE OR REPLACE FUNCTION public.set_support_donation_status(
  p_donation_id uuid,
  p_status text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text := lower(btrim(COALESCE(p_status, '')));
  v_user_id uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied: only administrators can update donation status'
      USING ERRCODE = '42501';
  END IF;

  IF v_status NOT IN ('confirmed', 'refunded') THEN
    RAISE EXCEPTION 'Invalid status: %', v_status
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.support_donations
  SET status = v_status
  WHERE id = p_donation_id
  RETURNING user_id INTO v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Donation record not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_user_id IS NOT NULL THEN
    PERFORM public.sync_patron_badge_to_profile(v_user_id);
  END IF;

  INSERT INTO public.audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    'set_support_donation_status',
    'support_donations',
    p_donation_id::text,
    jsonb_build_object('status', v_status)
  );

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.set_support_donation_status(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_support_donation_status(uuid, text) TO authenticated;

-- ============================================================
-- 3. Founder badge (is_founder) on public.community_masters
-- ============================================================
ALTER TABLE public.community_masters
  ADD COLUMN IF NOT EXISTS is_founder boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.guard_community_master_moderation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_privileged boolean :=
    public.is_staff()
    OR session_user IN ('postgres', 'supabase_admin')
    OR current_setting('request.jwt.claim.role', true) = 'service_role';
  v_count integer := 0;
BEGIN
  -- Allow internal nested aggregate sync triggers without resetting moderation status
  IF TG_OP = 'UPDATE'
     AND pg_trigger_depth() > 1
     AND current_setting('oraza.sync_master_aggregates', true) = 'on'
     AND NEW.author_id IS NOT DISTINCT FROM OLD.author_id
     AND NEW.title IS NOT DISTINCT FROM OLD.title
     AND NEW.category IS NOT DISTINCT FROM OLD.category
     AND NEW.city IS NOT DISTINCT FROM OLD.city
     AND NEW.village_id IS NOT DISTINCT FROM OLD.village_id
     AND NEW.description IS NOT DISTINCT FROM OLD.description
     AND NEW.price_hint IS NOT DISTINCT FROM OLD.price_hint
     AND NEW.contact_phone IS NOT DISTINCT FROM OLD.contact_phone
     AND NEW.telegram_handle IS NOT DISTINCT FROM OLD.telegram_handle
     AND NEW.website_url IS NOT DISTINCT FROM OLD.website_url
     AND NEW.ritual_tags IS NOT DISTINCT FROM OLD.ritual_tags
     AND NEW.status IS NOT DISTINCT FROM OLD.status
     AND NEW.is_verified IS NOT DISTINCT FROM OLD.is_verified
     AND NEW.halal_verified IS NOT DISTINCT FROM OLD.halal_verified
     AND NEW.is_featured IS NOT DISTINCT FROM OLD.is_featured
     AND NEW.is_founder IS NOT DISTINCT FROM OLD.is_founder
     AND NEW.verification_note IS NOT DISTINCT FROM OLD.verification_note
     AND NEW.verified_by IS NOT DISTINCT FROM OLD.verified_by
     AND NEW.verified_at IS NOT DISTINCT FROM OLD.verified_at THEN
    RETURN NEW;
  END IF;

  NEW.updated_at := now();

  IF TG_OP = 'INSERT' THEN
    IF NOT v_is_privileged THEN
      IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
      END IF;
      NEW.author_id := auth.uid();
      IF NEW.is_verified OR NEW.halal_verified OR NEW.is_featured OR NEW.is_founder OR NEW.status <> 'pending' THEN
        NEW.is_verified := false;
        NEW.halal_verified := false;
        NEW.is_featured := false;
        NEW.is_founder := false;
        NEW.status := 'pending';
      END IF;
      NEW.verification_note := NULL;
      NEW.verified_by := NULL;
      NEW.verified_at := NULL;
      NEW.rating_avg := 0;
      NEW.reviews_count := 0;
      NEW.photos_count := 0;

      PERFORM pg_advisory_xact_lock(hashtext('community_master_limit:' || auth.uid()::text));
      SELECT count(*)::integer INTO v_count
      FROM public.community_masters cm
      WHERE cm.author_id = auth.uid()
        AND cm.status IN ('pending', 'approved');
      IF v_count >= 5 THEN
        RAISE EXCEPTION 'Maximum 5 active or pending master listings allowed per account'
          USING ERRCODE = '22023';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE guard
  IF NOT v_is_privileged THEN
    IF NEW.is_verified IS DISTINCT FROM OLD.is_verified
       OR NEW.halal_verified IS DISTINCT FROM OLD.halal_verified
       OR NEW.is_featured IS DISTINCT FROM OLD.is_featured
       OR NEW.is_founder IS DISTINCT FROM OLD.is_founder
       OR NEW.verified_by IS DISTINCT FROM OLD.verified_by
       OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
       OR NEW.verification_note IS DISTINCT FROM OLD.verification_note
       OR NEW.rating_avg IS DISTINCT FROM OLD.rating_avg
       OR NEW.reviews_count IS DISTINCT FROM OLD.reviews_count
       OR NEW.photos_count IS DISTINCT FROM OLD.photos_count
       OR (NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'pending')
       OR NEW.author_id IS DISTINCT FROM OLD.author_id THEN
      RAISE EXCEPTION 'Forbidden: only staff may modify moderation, verification, or aggregate fields'
        USING ERRCODE = '42501';
    END IF;

    -- Editing an approved or rejected card sends it back to moderation and resets verification
    -- (historical is_founder status is intentionally preserved)
    IF OLD.status IN ('approved', 'rejected') THEN
      NEW.status := 'pending';
      NEW.is_verified := false;
      NEW.halal_verified := false;
      NEW.is_featured := false;
      NEW.is_founder := OLD.is_founder;
      NEW.verified_by := NULL;
      NEW.verified_at := NULL;
      NEW.verification_note := NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_community_master_moderation() FROM PUBLIC, anon, authenticated;

-- Drop legacy 6-arg signature before creating canonical 7-arg signature
DROP FUNCTION IF EXISTS public.moderate_community_master(uuid, text, boolean, boolean, boolean, text);

CREATE OR REPLACE FUNCTION public.moderate_community_master(
  p_id uuid,
  p_status text,
  p_is_verified boolean DEFAULT false,
  p_halal_verified boolean DEFAULT false,
  p_is_featured boolean DEFAULT false,
  p_note text DEFAULT NULL,
  p_is_founder boolean DEFAULT NULL
)
RETURNS public.community_masters
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.community_masters;
  v_clean_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'Forbidden: staff access required' USING ERRCODE = '42501';
  END IF;

  IF p_status NOT IN ('pending', 'approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid status: %', p_status USING ERRCODE = '22023';
  END IF;

  IF v_clean_note IS NOT NULL AND char_length(v_clean_note) > 300 THEN
    v_clean_note := left(v_clean_note, 300);
  END IF;

  UPDATE public.community_masters
  SET
    status = p_status,
    is_verified = CASE WHEN p_status = 'approved' THEN COALESCE(p_is_verified, false) ELSE false END,
    halal_verified = CASE WHEN p_status = 'approved' THEN COALESCE(p_halal_verified, false) ELSE false END,
    is_featured = CASE WHEN p_status = 'approved' THEN COALESCE(p_is_featured, false) ELSE false END,
    is_founder = CASE WHEN p_status = 'approved' THEN COALESCE(p_is_founder, is_founder) ELSE is_founder END,
    verification_note = v_clean_note,
    verified_by = CASE WHEN p_status = 'approved' THEN auth.uid() ELSE NULL END,
    verified_at = CASE WHEN p_status = 'approved' THEN now() ELSE NULL END,
    updated_at = now()
  WHERE id = p_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Master listing not found' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    'moderate_master_' || p_status,
    'community_master',
    p_id::text,
    jsonb_build_object(
      'is_verified', v_row.is_verified,
      'halal_verified', v_row.halal_verified,
      'is_featured', v_row.is_featured,
      'is_founder', v_row.is_founder
    )
  );

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.moderate_community_master(uuid, text, boolean, boolean, boolean, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.moderate_community_master(uuid, text, boolean, boolean, boolean, text, boolean) TO authenticated;

NOTIFY pgrst, 'reload schema';

-- Rollback:
-- DROP FUNCTION IF EXISTS public.set_support_donation_status(uuid, text);
-- DROP FUNCTION IF EXISTS public.record_support_donation(uuid, text, integer, text, timestamptz, text);
-- DROP FUNCTION IF EXISTS public.find_user_by_donor_code(text);
-- DROP FUNCTION IF EXISTS public.get_own_support_stats();
-- DROP TABLE IF EXISTS public.support_donations;
-- DROP FUNCTION IF EXISTS public.moderate_community_master(uuid, text, boolean, boolean, boolean, text, boolean);
-- (Restore 6-arg moderate_community_master from 20261229_community_masters.sql and sync_patron_badge_to_profile/update_user_badges from 20261224.)
-- ALTER TABLE public.community_masters DROP COLUMN IF EXISTS is_founder;
