-- Restrict direct SELECT access on public.profiles to non-contact columns (Part 2 of 2).
-- Apply only after the updated frontend bundle is deployed.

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

  IF safe_cols IS NULL OR safe_cols = '' THEN
    RAISE EXCEPTION 'No selectable columns resolved for public.profiles';
  END IF;

  EXECUTE 'REVOKE SELECT ON public.profiles FROM anon, authenticated';
  EXECUTE format('GRANT SELECT (%s) ON public.profiles TO anon, authenticated', safe_cols);
END $$;
