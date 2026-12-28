-- Ensure all frontend-selected columns exist on public.profiles, refresh grants/policy,
-- verify SELECT under authenticated/anon roles, and reload PostgREST schema cache.
-- Idempotent migration: safe to re-run on live database.

-- 1. Ensure all 11 columns queried by the frontend exist
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS name text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS provider text DEFAULT 'email';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS language text DEFAULT 'ru';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS village text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS trust_score integer DEFAULT 100;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS badges jsonb DEFAULT '[]'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();

-- 2. Ensure schema usage and safe non-contact column SELECT grants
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

-- 3. Ensure public profile SELECT policy exists
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Profiles are viewable by everyone" ON public.profiles;
CREATE POLICY "Profiles are viewable by everyone"
  ON public.profiles FOR SELECT
  USING (true);

-- 4. Verify live SELECT works under both authenticated and anon roles
DO $$
BEGIN
  SET LOCAL ROLE authenticated;
  PERFORM id, name, username, avatar_url, role, provider, language, village, trust_score, badges, created_at
  FROM public.profiles
  LIMIT 1;
  RESET ROLE;

  SET LOCAL ROLE anon;
  PERFORM id, name, username, avatar_url, role, provider, language, village, trust_score, badges, created_at
  FROM public.profiles
  LIMIT 1;
  RESET ROLE;
END $$;

-- 5. Reload PostgREST schema and config cache
NOTIFY pgrst, 'reload schema';
NOTIFY pgrst, 'reload config';

-- Rollback:
-- Added columns and grants are additive/safe to keep.
-- Policy rollback (only if needed): DROP POLICY IF EXISTS "Profiles are viewable by everyone" ON public.profiles;
