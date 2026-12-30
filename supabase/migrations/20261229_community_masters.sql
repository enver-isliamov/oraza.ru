-- PUB-15: Community Masters & Halal Services Directory
-- Idempotent migration with RLS, anti-fraud trigger, staff moderation RPC, and self-tests.

CREATE TABLE IF NOT EXISTS public.community_masters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 120),
  category text NOT NULL CHECK (
    category IN (
      'catering',
      'venue',
      'photo_video',
      'clothing',
      'decor',
      'ritual_services',
      'halal_market',
      'education',
      'umrah',
      'crafts'
    )
  ),
  city text NOT NULL CHECK (char_length(btrim(city)) BETWEEN 2 AND 80),
  village_id text,
  description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 10 AND 1200),
  price_hint text CHECK (price_hint IS NULL OR char_length(price_hint) <= 120),
  contact_phone text CHECK (contact_phone IS NULL OR char_length(contact_phone) <= 40),
  telegram_handle text CHECK (
    telegram_handle IS NULL
    OR btrim(telegram_handle) = ''
    OR telegram_handle ~ '^@?[a-zA-Z0-9_]{5,32}$'
  ),
  website_url text CHECK (
    website_url IS NULL
    OR btrim(website_url) = ''
    OR (website_url ~ '^https://[^\s]+$' AND char_length(website_url) <= 300)
  ),
  ritual_tags text[] NOT NULL DEFAULT '{}'::text[],
  halal_verified boolean NOT NULL DEFAULT false,
  is_verified boolean NOT NULL DEFAULT false,
  is_featured boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  verification_note text CHECK (verification_note IS NULL OR char_length(verification_note) <= 300),
  verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_community_masters_public
  ON public.community_masters (status, is_featured DESC, is_verified DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_community_masters_category
  ON public.community_masters (category)
  WHERE status = 'approved';

CREATE INDEX IF NOT EXISTS idx_community_masters_author
  ON public.community_masters (author_id);

CREATE INDEX IF NOT EXISTS idx_community_masters_ritual_tags
  ON public.community_masters USING GIN (ritual_tags);

-- Anti-fraud guard: non-staff cannot self-approve, toggle verification flags, or exceed 5 listings
CREATE OR REPLACE FUNCTION public.guard_community_master_moderation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_staff boolean := public.is_staff();
  v_count integer := 0;
BEGIN
  NEW.updated_at := now();

  IF TG_OP = 'INSERT' THEN
    IF NOT v_is_staff THEN
      IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
      END IF;
      NEW.author_id := auth.uid();
      IF NEW.is_verified OR NEW.halal_verified OR NEW.is_featured OR NEW.status <> 'pending' THEN
        NEW.is_verified := false;
        NEW.halal_verified := false;
        NEW.is_featured := false;
        NEW.status := 'pending';
      END IF;
      NEW.verification_note := NULL;
      NEW.verified_by := NULL;
      NEW.verified_at := NULL;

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
  IF NOT v_is_staff THEN
    IF NEW.is_verified IS DISTINCT FROM OLD.is_verified
       OR NEW.halal_verified IS DISTINCT FROM OLD.halal_verified
       OR NEW.is_featured IS DISTINCT FROM OLD.is_featured
       OR NEW.verified_by IS DISTINCT FROM OLD.verified_by
       OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
       OR NEW.verification_note IS DISTINCT FROM OLD.verification_note
       OR (NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'pending')
       OR NEW.author_id IS DISTINCT FROM OLD.author_id THEN
      RAISE EXCEPTION 'Forbidden: only staff may modify moderation or verification fields'
        USING ERRCODE = '42501';
    END IF;

    -- Editing an approved or rejected card sends it back to moderation and resets verification
    IF OLD.status IN ('approved', 'rejected') THEN
      NEW.status := 'pending';
      NEW.is_verified := false;
      NEW.halal_verified := false;
      NEW.is_featured := false;
      NEW.verified_by := NULL;
      NEW.verified_at := NULL;
      NEW.verification_note := NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_guard_community_master_moderation ON public.community_masters;
CREATE TRIGGER tr_guard_community_master_moderation
  BEFORE INSERT OR UPDATE ON public.community_masters
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_community_master_moderation();

REVOKE ALL ON public.community_masters FROM PUBLIC;
GRANT SELECT ON public.community_masters TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.community_masters TO authenticated;

ALTER TABLE public.community_masters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public views approved community masters" ON public.community_masters;
CREATE POLICY "Public views approved community masters"
  ON public.community_masters FOR SELECT
  USING (
    status = 'approved'
    OR auth.uid() = author_id
    OR public.is_staff()
  );

DROP POLICY IF EXISTS "Authenticated users submit own community masters" ON public.community_masters;
CREATE POLICY "Authenticated users submit own community masters"
  ON public.community_masters FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS "Owners and staff update community masters" ON public.community_masters;
CREATE POLICY "Owners and staff update community masters"
  ON public.community_masters FOR UPDATE
  TO authenticated
  USING (auth.uid() = author_id OR public.is_staff())
  WITH CHECK (auth.uid() = author_id OR public.is_staff());

DROP POLICY IF EXISTS "Owners and staff delete community masters" ON public.community_masters;
CREATE POLICY "Owners and staff delete community masters"
  ON public.community_masters FOR DELETE
  TO authenticated
  USING (auth.uid() = author_id OR public.is_staff());

-- Staff-only moderation RPC with audit log entry
CREATE OR REPLACE FUNCTION public.moderate_community_master(
  p_id uuid,
  p_status text,
  p_is_verified boolean DEFAULT false,
  p_halal_verified boolean DEFAULT false,
  p_is_featured boolean DEFAULT false,
  p_note text DEFAULT NULL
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
      'note', v_row.verification_note
    )
  );

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.moderate_community_master(uuid, text, boolean, boolean, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.moderate_community_master(uuid, text, boolean, boolean, boolean, text) TO authenticated;

-- Self-test under anon and authenticated
DO $$
BEGIN
  SET LOCAL ROLE anon;
  PERFORM id, title, category, status, is_verified, halal_verified
  FROM public.community_masters
  LIMIT 1;
  RESET ROLE;

  SET LOCAL ROLE authenticated;
  PERFORM id, title, category, status, is_verified, halal_verified
  FROM public.community_masters
  LIMIT 1;
  RESET ROLE;
END $$;

NOTIFY pgrst, 'reload schema';
