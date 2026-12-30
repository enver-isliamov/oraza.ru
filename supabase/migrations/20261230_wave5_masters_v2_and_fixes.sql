-- Wave 5 Part 2 (PUB-20b + PR #31 Codex fix):
-- 1. Attach fundraiser staff alert trigger to public.meetings (instead of village_meetings)
-- 2. Extend public.community_masters with aggregate columns (rating_avg, reviews_count, photos_count)
-- 3. Create public.master_portfolio_photos + Storage bucket 'master-portfolio' (max 6 photos, 2 MB)
-- 4. Create public.master_reviews with anti-fraud triggers (1 review/user/master, no self-review, premoderation)
-- 5. Staff moderation RPC moderate_master_review() with audit_logs + staff alerts on pending reviews
-- 6. Self-tests & PostgREST schema cache reload

-- ============================================================
-- 1. Fix Codex PR #31 Finding #2: alert trigger on public.meetings
-- ============================================================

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

-- ============================================================
-- 2. Community Masters aggregate columns & hardened guard trigger
-- ============================================================

ALTER TABLE public.community_masters
  ADD COLUMN IF NOT EXISTS rating_avg numeric(3,2) NOT NULL DEFAULT 0 CHECK (rating_avg >= 0 AND rating_avg <= 5),
  ADD COLUMN IF NOT EXISTS reviews_count integer NOT NULL DEFAULT 0 CHECK (reviews_count >= 0),
  ADD COLUMN IF NOT EXISTS photos_count integer NOT NULL DEFAULT 0 CHECK (photos_count >= 0);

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
     AND NEW.verification_note IS NOT DISTINCT FROM OLD.verification_note
     AND NEW.verified_by IS NOT DISTINCT FROM OLD.verified_by
     AND NEW.verified_at IS NOT DISTINCT FROM OLD.verified_at THEN
    RETURN NEW;
  END IF;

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
  IF NOT v_is_staff THEN
    IF NEW.is_verified IS DISTINCT FROM OLD.is_verified
       OR NEW.halal_verified IS DISTINCT FROM OLD.halal_verified
       OR NEW.is_featured IS DISTINCT FROM OLD.is_featured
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

-- ============================================================
-- 3. Master Portfolio Photos & Storage Bucket ('master-portfolio')
-- ============================================================

CREATE TABLE IF NOT EXISTS public.master_portfolio_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  master_id uuid NOT NULL REFERENCES public.community_masters(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  storage_path text NOT NULL CHECK (length(btrim(storage_path)) > 0 AND length(storage_path) <= 500),
  image_url text NOT NULL CHECK (image_url ~ '^https://[^[:space:]]+$' AND length(image_url) <= 1000),
  caption text NOT NULL DEFAULT '' CHECK (length(caption) <= 200),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_master_portfolio_photos_master
  ON public.master_portfolio_photos (master_id, sort_order ASC, created_at ASC);

CREATE OR REPLACE FUNCTION public.guard_master_portfolio_photo_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_exists boolean := false;
  v_count integer := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('master_portfolio:' || NEW.master_id::text));

  SELECT EXISTS (SELECT 1 FROM public.community_masters WHERE id = NEW.master_id)
    INTO v_exists;

  IF NOT v_exists THEN
    RAISE EXCEPTION 'Master listing not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT count(*)::integer INTO v_count
  FROM public.master_portfolio_photos
  WHERE master_id = NEW.master_id;

  IF v_count >= 6 THEN
    RAISE EXCEPTION 'Maximum 6 portfolio photos allowed per master'
      USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_guard_master_portfolio_photo_insert ON public.master_portfolio_photos;
CREATE TRIGGER tr_guard_master_portfolio_photo_insert
  BEFORE INSERT ON public.master_portfolio_photos
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_master_portfolio_photo_insert();

CREATE OR REPLACE FUNCTION public.guard_master_portfolio_photo_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.master_id IS DISTINCT FROM OLD.master_id
     OR NEW.author_id IS DISTINCT FROM OLD.author_id
     OR NEW.storage_path IS DISTINCT FROM OLD.storage_path
     OR NEW.image_url IS DISTINCT FROM OLD.image_url THEN
    RAISE EXCEPTION 'Forbidden: immutable portfolio photo fields cannot be changed'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_guard_master_portfolio_photo_update ON public.master_portfolio_photos;
CREATE TRIGGER tr_guard_master_portfolio_photo_update
  BEFORE UPDATE ON public.master_portfolio_photos
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_master_portfolio_photo_update();

CREATE OR REPLACE FUNCTION public.recalculate_master_photos_count(p_master_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prev text := current_setting('oraza.sync_master_aggregates', true);
  v_count integer := 0;
BEGIN
  IF p_master_id IS NULL THEN
    RETURN;
  END IF;

  SELECT count(*)::integer INTO v_count
  FROM public.master_portfolio_photos
  WHERE master_id = p_master_id;

  PERFORM set_config('oraza.sync_master_aggregates', 'on', true);
  UPDATE public.community_masters
  SET photos_count = v_count
  WHERE id = p_master_id;
  PERFORM set_config('oraza.sync_master_aggregates', COALESCE(v_prev, 'off'), true);
END;
$$;

REVOKE ALL ON FUNCTION public.recalculate_master_photos_count(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.sync_master_photos_count_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.recalculate_master_photos_count(OLD.master_id);
  ELSE
    PERFORM public.recalculate_master_photos_count(NEW.master_id);
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_master_photos_count_trigger() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tr_sync_master_photos_count ON public.master_portfolio_photos;
CREATE TRIGGER tr_sync_master_photos_count
  AFTER INSERT OR DELETE ON public.master_portfolio_photos
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_master_photos_count_trigger();

-- Cleanup queue for Storage objects removed via DB cascade delete
CREATE TABLE IF NOT EXISTS public.master_portfolio_storage_cleanup_queue (
  storage_path text PRIMARY KEY,
  master_id uuid NOT NULL,
  queued_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.master_portfolio_storage_cleanup_queue FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.master_portfolio_storage_cleanup_queue TO authenticated;
ALTER TABLE public.master_portfolio_storage_cleanup_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff can view master portfolio cleanup queue" ON public.master_portfolio_storage_cleanup_queue;
CREATE POLICY "Staff can view master portfolio cleanup queue"
  ON public.master_portfolio_storage_cleanup_queue FOR SELECT
  TO authenticated
  USING (public.is_staff());

DROP POLICY IF EXISTS "Staff can clear master portfolio cleanup queue" ON public.master_portfolio_storage_cleanup_queue;
CREATE POLICY "Staff can clear master portfolio cleanup queue"
  ON public.master_portfolio_storage_cleanup_queue FOR DELETE
  TO authenticated
  USING (public.is_staff());

CREATE OR REPLACE FUNCTION public.queue_master_portfolio_cleanup_on_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.master_portfolio_storage_cleanup_queue (storage_path, master_id)
  SELECT mpp.storage_path, mpp.master_id
  FROM public.master_portfolio_photos mpp
  WHERE mpp.master_id = OLD.id
    AND mpp.storage_path IS NOT NULL
    AND btrim(mpp.storage_path) <> ''
  ON CONFLICT (storage_path) DO NOTHING;
  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.queue_master_portfolio_cleanup_on_delete() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tr_queue_master_portfolio_cleanup ON public.community_masters;
CREATE TRIGGER tr_queue_master_portfolio_cleanup
  BEFORE DELETE ON public.community_masters
  FOR EACH ROW
  EXECUTE FUNCTION public.queue_master_portfolio_cleanup_on_delete();

REVOKE ALL ON public.master_portfolio_photos FROM PUBLIC;
GRANT SELECT ON public.master_portfolio_photos TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.master_portfolio_photos TO authenticated;

ALTER TABLE public.master_portfolio_photos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "View portfolio photos for visible masters" ON public.master_portfolio_photos;
CREATE POLICY "View portfolio photos for visible masters"
  ON public.master_portfolio_photos FOR SELECT
  USING (
    public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.community_masters cm
      WHERE cm.id = master_id
        AND (cm.status = 'approved' OR cm.author_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Owners and staff insert master portfolio photos" ON public.master_portfolio_photos;
CREATE POLICY "Owners and staff insert master portfolio photos"
  ON public.master_portfolio_photos FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = author_id
    AND storage_path LIKE (auth.uid()::text || '/' || master_id::text || '/%')
    AND (
      public.is_staff()
      OR EXISTS (
        SELECT 1 FROM public.community_masters cm
        WHERE cm.id = master_id
          AND cm.author_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "Owners and staff update master portfolio photos" ON public.master_portfolio_photos;
CREATE POLICY "Owners and staff update master portfolio photos"
  ON public.master_portfolio_photos FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = author_id
    OR public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.community_masters cm
      WHERE cm.id = master_id AND cm.author_id = auth.uid()
    )
  )
  WITH CHECK (
    auth.uid() = author_id
    OR public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.community_masters cm
      WHERE cm.id = master_id AND cm.author_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Owners and staff delete master portfolio photos" ON public.master_portfolio_photos;
CREATE POLICY "Owners and staff delete master portfolio photos"
  ON public.master_portfolio_photos FOR DELETE
  TO authenticated
  USING (
    auth.uid() = author_id
    OR public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.community_masters cm
      WHERE cm.id = master_id AND cm.author_id = auth.uid()
    )
  );

-- Storage bucket 'master-portfolio' (JPG/PNG/WebP up to 2 MB)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('master-portfolio', 'master-portfolio', true, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 2097152,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

CREATE OR REPLACE FUNCTION public.can_upload_master_portfolio_object(p_name text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_segs text[];
  v_master_id_text text;
  v_master_id uuid;
  v_filename text;
  v_is_allowed_owner boolean := false;
  v_photos_count integer := 0;
  v_objects_count integer := 0;
BEGIN
  IF v_uid IS NULL OR p_name IS NULL THEN
    RETURN false;
  END IF;

  v_segs := string_to_array(p_name, '/');
  IF array_length(v_segs, 1) IS DISTINCT FROM 3 THEN
    RETURN false;
  END IF;

  IF v_segs[1] IS DISTINCT FROM v_uid::text THEN
    RETURN false;
  END IF;

  v_master_id_text := v_segs[2];
  v_filename := v_segs[3];

  IF v_master_id_text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN false;
  END IF;

  IF v_filename !~ '^[0-9a-f-]+\.(jpg|jpeg|png|webp)$' THEN
    RETURN false;
  END IF;

  v_master_id := v_master_id_text::uuid;

  SELECT EXISTS (
    SELECT 1 FROM public.community_masters cm
    WHERE cm.id = v_master_id
      AND (cm.author_id = v_uid OR public.is_staff())
  ) INTO v_is_allowed_owner;

  IF NOT v_is_allowed_owner THEN
    RETURN false;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('master_portfolio_upload:' || v_master_id_text));

  SELECT count(*)::integer INTO v_photos_count
  FROM public.master_portfolio_photos mpp
  WHERE mpp.master_id = v_master_id;

  IF v_photos_count >= 6 THEN
    RETURN false;
  END IF;

  SELECT count(*)::integer INTO v_objects_count
  FROM storage.objects o
  WHERE o.bucket_id = 'master-portfolio'
    AND lower(split_part(o.name, '/', 2)) = v_master_id_text
    AND o.name <> p_name;

  IF v_objects_count >= 6 THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.can_upload_master_portfolio_object(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_upload_master_portfolio_object(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.can_delete_master_portfolio_object(p_name text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_segs text[];
  v_master_id uuid;
BEGIN
  IF v_uid IS NULL OR p_name IS NULL THEN
    RETURN false;
  END IF;

  IF public.is_staff() THEN
    RETURN true;
  END IF;

  IF (storage.foldername(p_name))[1] = v_uid::text THEN
    RETURN true;
  END IF;

  v_segs := string_to_array(p_name, '/');
  IF array_length(v_segs, 1) IS DISTINCT FROM 3 THEN
    RETURN false;
  END IF;

  IF v_segs[2] !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
    RETURN false;
  END IF;

  v_master_id := v_segs[2]::uuid;

  RETURN EXISTS (
    SELECT 1 FROM public.community_masters cm
    WHERE cm.id = v_master_id AND cm.author_id = v_uid
  );
END;
$$;

REVOKE ALL ON FUNCTION public.can_delete_master_portfolio_object(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_delete_master_portfolio_object(text) TO authenticated;

DROP POLICY IF EXISTS "Public read master portfolio" ON storage.objects;
CREATE POLICY "Public read master portfolio"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'master-portfolio');

DROP POLICY IF EXISTS "Owners and staff upload master portfolio" ON storage.objects;
CREATE POLICY "Owners and staff upload master portfolio"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'master-portfolio'
    AND public.can_upload_master_portfolio_object(name)
  );

DROP POLICY IF EXISTS "Owners and staff delete master portfolio" ON storage.objects;
CREATE POLICY "Owners and staff delete master portfolio"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'master-portfolio'
    AND public.can_delete_master_portfolio_object(name)
  );

-- ============================================================
-- 4. Master Reviews with Anti-Fraud Triggers & Moderation RPC
-- ============================================================

CREATE TABLE IF NOT EXISTS public.master_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  master_id uuid NOT NULL REFERENCES public.community_masters(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL CHECK (char_length(btrim(comment)) BETWEEN 5 AND 800),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  moderator_note text CHECK (moderator_note IS NULL OR char_length(moderator_note) <= 300),
  moderated_by uuid,
  moderated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT master_reviews_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.profiles(id) ON DELETE CASCADE,
  CONSTRAINT master_reviews_moderated_by_fkey FOREIGN KEY (moderated_by) REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT master_reviews_unique_author_per_master UNIQUE (master_id, author_id)
);

CREATE INDEX IF NOT EXISTS idx_master_reviews_master_status
  ON public.master_reviews (master_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_master_reviews_author
  ON public.master_reviews (author_id);

CREATE OR REPLACE FUNCTION public.guard_master_review()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_staff boolean := public.is_staff();
  v_master_author_id uuid;
  v_master_status text;
BEGIN
  SELECT cm.author_id, cm.status
    INTO v_master_author_id, v_master_status
  FROM public.community_masters cm
  WHERE cm.id = NEW.master_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Master listing not found' USING ERRCODE = 'P0002';
  END IF;

  NEW.updated_at := now();

  IF TG_OP = 'INSERT' THEN
    IF v_master_status IS DISTINCT FROM 'approved' THEN
      RAISE EXCEPTION 'Reviews can only be submitted for approved masters'
        USING ERRCODE = '22023';
    END IF;

    IF NOT v_is_staff THEN
      IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
      END IF;
      NEW.author_id := auth.uid();
      NEW.status := 'pending';
      NEW.moderator_note := NULL;
      NEW.moderated_by := NULL;
      NEW.moderated_at := NULL;
    END IF;

    -- Self-review ban applies to everyone including staff
    IF v_master_author_id IS NOT NULL AND v_master_author_id = NEW.author_id THEN
      RAISE EXCEPTION 'Forbidden: master owner cannot review own listing'
        USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
  END IF;

  -- UPDATE guard
  IF NOT v_is_staff THEN
    IF NEW.master_id IS DISTINCT FROM OLD.master_id
       OR NEW.author_id IS DISTINCT FROM OLD.author_id
       OR NEW.moderator_note IS DISTINCT FROM OLD.moderator_note
       OR NEW.moderated_by IS DISTINCT FROM OLD.moderated_by
       OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
       OR (NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'pending') THEN
      RAISE EXCEPTION 'Forbidden: only staff may modify review moderation fields'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.status IN ('approved', 'rejected')
       AND (NEW.rating IS DISTINCT FROM OLD.rating OR NEW.comment IS DISTINCT FROM OLD.comment) THEN
      NEW.status := 'pending';
      NEW.moderator_note := NULL;
      NEW.moderated_by := NULL;
      NEW.moderated_at := NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_guard_master_review ON public.master_reviews;
CREATE TRIGGER tr_guard_master_review
  BEFORE INSERT OR UPDATE ON public.master_reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_master_review();

CREATE OR REPLACE FUNCTION public.recalculate_master_rating(p_master_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prev text := current_setting('oraza.sync_master_aggregates', true);
  v_avg numeric(3,2) := 0;
  v_count integer := 0;
BEGIN
  IF p_master_id IS NULL THEN
    RETURN;
  END IF;

  SELECT
    COALESCE(ROUND(AVG(mr.rating)::numeric, 2), 0)::numeric(3,2),
    count(*)::integer
  INTO v_avg, v_count
  FROM public.master_reviews mr
  WHERE mr.master_id = p_master_id
    AND mr.status = 'approved';

  PERFORM set_config('oraza.sync_master_aggregates', 'on', true);
  UPDATE public.community_masters
  SET rating_avg = v_avg,
      reviews_count = v_count
  WHERE id = p_master_id;
  PERFORM set_config('oraza.sync_master_aggregates', COALESCE(v_prev, 'off'), true);
END;
$$;

REVOKE ALL ON FUNCTION public.recalculate_master_rating(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.sync_master_rating_aggregates_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.recalculate_master_rating(OLD.master_id);
  ELSIF TG_OP = 'UPDATE' AND OLD.master_id IS DISTINCT FROM NEW.master_id THEN
    PERFORM public.recalculate_master_rating(OLD.master_id);
    PERFORM public.recalculate_master_rating(NEW.master_id);
  ELSE
    PERFORM public.recalculate_master_rating(NEW.master_id);
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_master_rating_aggregates_trigger() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tr_sync_master_rating_aggregates ON public.master_reviews;
CREATE TRIGGER tr_sync_master_rating_aggregates
  AFTER INSERT OR UPDATE OR DELETE ON public.master_reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_master_rating_aggregates_trigger();

-- Staff alert on new or re-submitted pending review
CREATE OR REPLACE FUNCTION public.alert_staff_on_master_review_pending()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_title text;
BEGIN
  IF NEW.status = 'pending' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'pending') THEN
    SELECT cm.title INTO v_title
    FROM public.community_masters cm
    WHERE cm.id = NEW.master_id;

    PERFORM public.notify_staff_event(
      'Новый отзыв о мастере',
      left(COALESCE(v_title, 'Мастер') || ' (' || NEW.rating || '★): ' || NEW.comment, 200),
      '/admin',
      NEW.author_id
    );
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.alert_staff_on_master_review_pending() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_master_review_pending_alert ON public.master_reviews;
CREATE TRIGGER on_master_review_pending_alert
  AFTER INSERT OR UPDATE OF status ON public.master_reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.alert_staff_on_master_review_pending();

-- Staff-only review moderation RPC with audit log
CREATE OR REPLACE FUNCTION public.moderate_master_review(
  p_review_id uuid,
  p_status text,
  p_note text DEFAULT NULL
)
RETURNS public.master_reviews
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.master_reviews;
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

  UPDATE public.master_reviews
  SET
    status = p_status,
    moderator_note = v_clean_note,
    moderated_by = auth.uid(),
    moderated_at = now(),
    updated_at = now()
  WHERE id = p_review_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Review not found' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    'moderate_master_review_' || p_status,
    'master_review',
    p_review_id::text,
    jsonb_build_object(
      'master_id', v_row.master_id,
      'rating', v_row.rating,
      'note', v_row.moderator_note
    )
  );

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.moderate_master_review(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.moderate_master_review(uuid, text, text) TO authenticated;

REVOKE ALL ON public.master_reviews FROM PUBLIC;
GRANT SELECT ON public.master_reviews TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.master_reviews TO authenticated;

ALTER TABLE public.master_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public views approved master reviews" ON public.master_reviews;
CREATE POLICY "Public views approved master reviews"
  ON public.master_reviews FOR SELECT
  USING (
    status = 'approved'
    OR auth.uid() = author_id
    OR public.is_staff()
  );

DROP POLICY IF EXISTS "Authenticated users submit own master reviews" ON public.master_reviews;
CREATE POLICY "Authenticated users submit own master reviews"
  ON public.master_reviews FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS "Authors and staff update master reviews" ON public.master_reviews;
CREATE POLICY "Authors and staff update master reviews"
  ON public.master_reviews FOR UPDATE
  TO authenticated
  USING (auth.uid() = author_id OR public.is_staff())
  WITH CHECK (auth.uid() = author_id OR public.is_staff());

DROP POLICY IF EXISTS "Authors and staff delete master reviews" ON public.master_reviews;
CREATE POLICY "Authors and staff delete master reviews"
  ON public.master_reviews FOR DELETE
  TO authenticated
  USING (auth.uid() = author_id OR public.is_staff());

-- Backfill aggregates for any existing rows (idempotent)
DO $$
DECLARE
  v_id uuid;
BEGIN
  FOR v_id IN SELECT id FROM public.community_masters LOOP
    PERFORM public.recalculate_master_photos_count(v_id);
    PERFORM public.recalculate_master_rating(v_id);
  END LOOP;
END $$;

-- ============================================================
-- 5. Self-tests & PostgREST reload
-- ============================================================

DO $$
DECLARE
  v_trigger_ok boolean := false;
BEGIN
  IF to_regclass('public.meetings') IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1
      FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = 'meetings'
        AND t.tgname = 'on_meeting_fund_staff_alert'
        AND NOT t.tgisinternal
    ) INTO v_trigger_ok;

    IF NOT v_trigger_ok THEN
      RAISE EXCEPTION 'Self-test failed: trigger on_meeting_fund_staff_alert missing on public.meetings';
    END IF;
  END IF;

  IF public.can_upload_master_portfolio_object('bad/path') THEN
    RAISE EXCEPTION 'Self-test failed: can_upload_master_portfolio_object(bad/path) returned true';
  END IF;

  IF public.can_delete_master_portfolio_object('bad/path') THEN
    RAISE EXCEPTION 'Self-test failed: can_delete_master_portfolio_object(bad/path) returned true';
  END IF;

  SET LOCAL ROLE anon;
  PERFORM id, rating_avg, reviews_count, photos_count FROM public.community_masters LIMIT 1;
  PERFORM id, master_id, image_url FROM public.master_portfolio_photos LIMIT 1;
  PERFORM id, master_id, rating, status FROM public.master_reviews LIMIT 1;
  RESET ROLE;

  SET LOCAL ROLE authenticated;
  PERFORM id, rating_avg, reviews_count, photos_count FROM public.community_masters LIMIT 1;
  PERFORM id, master_id, image_url FROM public.master_portfolio_photos LIMIT 1;
  PERFORM id, master_id, rating, status FROM public.master_reviews LIMIT 1;
  RESET ROLE;
END $$;

NOTIFY pgrst, 'reload schema';
