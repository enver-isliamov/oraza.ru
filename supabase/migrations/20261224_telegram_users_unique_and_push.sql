-- PUB-05: Ensure UNIQUE(user_id) on telegram_users for ON CONFLICT (user_id),
-- harden generate_telegram_auth_code(), and index push_subscriptions(user_id).
-- Idempotent migration with rollback instructions at the bottom.

-- 1. Remove orphan rows without user_id and deduplicate by user_id
--    (prefer rows that already have a linked chat_id, then the newest row).
DELETE FROM public.telegram_users
WHERE user_id IS NULL;

DELETE FROM public.telegram_users tu
USING (
  SELECT id
  FROM (
    SELECT
      id,
      row_number() OVER (
        PARTITION BY user_id
        ORDER BY (chat_id IS NOT NULL) DESC,
                 updated_at DESC NULLS LAST,
                 created_at DESC NULLS LAST,
                 id DESC
      ) AS rn
    FROM public.telegram_users
  ) ranked
  WHERE ranked.rn > 1
) dup
WHERE tu.id = dup.id;

-- 2. Enforce NOT NULL on user_id safely.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'telegram_users'
      AND column_name = 'user_id'
      AND is_nullable = 'YES'
  ) THEN
    ALTER TABLE public.telegram_users
      ALTER COLUMN user_id SET NOT NULL;
  END IF;
END $$;

-- 3. Ensure a UNIQUE constraint exists on exactly (user_id).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = c.conkey[1]
    WHERE n.nspname = 'public'
      AND t.relname = 'telegram_users'
      AND c.contype IN ('u', 'p')
      AND array_length(c.conkey, 1) = 1
      AND a.attname = 'user_id'
  ) AND NOT EXISTS (
    SELECT 1
    FROM pg_index i
    JOIN pg_class t ON t.oid = i.indrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = i.indkey[0]
    WHERE n.nspname = 'public'
      AND t.relname = 'telegram_users'
      AND i.indisunique
      AND i.indnatts = 1
      AND a.attname = 'user_id'
  ) THEN
    ALTER TABLE public.telegram_users
      ADD CONSTRAINT telegram_users_user_id_key UNIQUE (user_id);
  END IF;
END $$;

-- Drop redundant non-unique index (the unique constraint provides its own unique index).
DROP INDEX IF EXISTS public.idx_telegram_users_user_id;

-- 4. Harden generate_telegram_auth_code() with fixed search_path, retry loop on code collisions,
--    and explicit authenticated-only execute privileges.
CREATE OR REPLACE FUNCTION public.generate_telegram_auth_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_code text;
  target_user_id uuid;
  attempts integer := 0;
BEGIN
  target_user_id := auth.uid();

  IF target_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  LOOP
    attempts := attempts + 1;
    new_code := lpad(floor(random() * 900000 + 100000)::int::text, 6, '0');

    EXIT WHEN NOT EXISTS (
      SELECT 1
      FROM public.telegram_users
      WHERE auth_code = new_code
        AND user_id <> target_user_id
    ) OR attempts >= 10;
  END LOOP;

  INSERT INTO public.telegram_users (user_id, auth_code, auth_code_expires_at, updated_at)
  VALUES (target_user_id, new_code, now() + interval '15 minutes', now())
  ON CONFLICT (user_id) DO UPDATE
  SET auth_code = EXCLUDED.auth_code,
      auth_code_expires_at = EXCLUDED.auth_code_expires_at,
      updated_at = now();

  RETURN new_code;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_telegram_auth_code() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_telegram_auth_code() TO authenticated;

-- 5. Index push_subscriptions lookups by user_id.
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id
  ON public.push_subscriptions (user_id);

-- Rollback SQL (manual, if needed):
-- DROP INDEX IF EXISTS public.idx_push_subscriptions_user_id;
-- ALTER TABLE public.telegram_users DROP CONSTRAINT IF EXISTS telegram_users_user_id_key;
-- ALTER TABLE public.telegram_users ALTER COLUMN user_id DROP NOT NULL;
-- CREATE INDEX IF NOT EXISTS idx_telegram_users_user_id ON public.telegram_users(user_id);
