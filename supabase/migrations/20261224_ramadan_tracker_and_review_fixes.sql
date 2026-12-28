-- PUB-10 Ramadan fasting tracker & qaza counters + PR #20 profile hardening fixes.
-- Idempotent migration: safe to re-run on live database.

-- 1. PR #20 review fix: backfill missing/empty profile names and enforce default
UPDATE public.profiles p
SET name = COALESCE(
  NULLIF(btrim(u.raw_user_meta_data->>'full_name'), ''),
  NULLIF(btrim(u.raw_user_meta_data->>'name'), ''),
  NULLIF(split_part(COALESCE(u.email, ''), '@', 1), ''),
  'Пользователь'
)
FROM auth.users u
WHERE p.id = u.id
  AND (p.name IS NULL OR btrim(p.name) = '');

UPDATE public.profiles
SET name = 'Пользователь'
WHERE name IS NULL OR btrim(name) = '';

ALTER TABLE public.profiles ALTER COLUMN name SET DEFAULT 'Пользователь';

-- 2. PR #20 review fix: preserve case-insensitive uniqueness on username when absent
DO $$
DECLARE
  has_unique_username boolean;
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
      AND pg_get_indexdef(i.indexrelid) ILIKE '%(username)%'
  ) OR EXISTS (
    SELECT 1
    FROM pg_index i
    JOIN pg_class c ON c.oid = i.indrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'profiles'
      AND i.indisunique
      AND pg_get_indexdef(i.indexrelid) ILIKE '%lower(username)%'
  ) INTO has_unique_username;

  IF NOT has_unique_username THEN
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

-- 3. Ramadan fasting logs (private per user)
CREATE TABLE IF NOT EXISTS public.ramadan_fasting_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  hijri_year integer NOT NULL CHECK (hijri_year BETWEEN 1440 AND 1550),
  ramadan_day smallint NOT NULL CHECK (ramadan_day BETWEEN 1 AND 30),
  status text NOT NULL CHECK (status IN ('fasted', 'missed', 'made_up', 'exempt')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, hijri_year, ramadan_day)
);

CREATE INDEX IF NOT EXISTS idx_ramadan_fasting_logs_user_year
  ON public.ramadan_fasting_logs (user_id, hijri_year);

REVOKE ALL ON public.ramadan_fasting_logs FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ramadan_fasting_logs TO authenticated;

ALTER TABLE public.ramadan_fasting_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own ramadan logs" ON public.ramadan_fasting_logs;
CREATE POLICY "Users can view own ramadan logs"
  ON public.ramadan_fasting_logs FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own ramadan logs" ON public.ramadan_fasting_logs;
CREATE POLICY "Users can insert own ramadan logs"
  ON public.ramadan_fasting_logs FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own ramadan logs" ON public.ramadan_fasting_logs;
CREATE POLICY "Users can update own ramadan logs"
  ON public.ramadan_fasting_logs FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own ramadan logs" ON public.ramadan_fasting_logs;
CREATE POLICY "Users can delete own ramadan logs"
  ON public.ramadan_fasting_logs FOR DELETE
  USING (auth.uid() = user_id);

-- 4. Qaza counters for missed fasts and prayers (private per user)
CREATE TABLE IF NOT EXISTS public.qaza_counters (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  fasting_days integer NOT NULL DEFAULT 0 CHECK (fasting_days >= 0 AND fasting_days <= 36500),
  fajr integer NOT NULL DEFAULT 0 CHECK (fajr >= 0 AND fajr <= 36500),
  dhuhr integer NOT NULL DEFAULT 0 CHECK (dhuhr >= 0 AND dhuhr <= 36500),
  asr integer NOT NULL DEFAULT 0 CHECK (asr >= 0 AND asr <= 36500),
  maghrib integer NOT NULL DEFAULT 0 CHECK (maghrib >= 0 AND maghrib <= 36500),
  isha integer NOT NULL DEFAULT 0 CHECK (isha >= 0 AND isha <= 36500),
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.qaza_counters FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.qaza_counters TO authenticated;

ALTER TABLE public.qaza_counters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own qaza counters" ON public.qaza_counters;
CREATE POLICY "Users can view own qaza counters"
  ON public.qaza_counters FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own qaza counters" ON public.qaza_counters;
CREATE POLICY "Users can insert own qaza counters"
  ON public.qaza_counters FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own qaza counters" ON public.qaza_counters;
CREATE POLICY "Users can update own qaza counters"
  ON public.qaza_counters FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own qaza counters" ON public.qaza_counters;
CREATE POLICY "Users can delete own qaza counters"
  ON public.qaza_counters FOR DELETE
  USING (auth.uid() = user_id);

-- 5. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';

-- Rollback:
-- DROP TABLE IF EXISTS public.ramadan_fasting_logs;
-- DROP TABLE IF EXISTS public.qaza_counters;
-- DROP INDEX IF EXISTS public.profiles_username_lower_uidx;
