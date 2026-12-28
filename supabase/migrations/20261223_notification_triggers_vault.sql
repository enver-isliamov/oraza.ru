-- Dispatch notification triggers to Edge Functions using pg_net and Supabase Vault.
-- Idempotent migration: safe to run even before Vault secrets are populated.

DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_net;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'pg_net extension could not be enabled automatically: %', SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION public.dispatch_notification_edge_function(
  p_function_name text,
  p_record jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_base_url text;
  v_internal_secret text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
    RETURN;
  END IF;

  IF to_regclass('vault.decrypted_secrets') IS NULL THEN
    RETURN;
  END IF;

  SELECT decrypted_secret INTO v_base_url
  FROM vault.decrypted_secrets
  WHERE name = 'edge_functions_base_url'
  LIMIT 1;

  SELECT decrypted_secret INTO v_internal_secret
  FROM vault.decrypted_secrets
  WHERE name = 'internal_function_secret'
  LIMIT 1;

  IF COALESCE(v_base_url, '') = '' OR COALESCE(v_internal_secret, '') = '' THEN
    RETURN;
  END IF;

  PERFORM net.http_post(
    url := rtrim(v_base_url, '/') || '/' || p_function_name,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-internal-secret', v_internal_secret
    ),
    body := jsonb_build_object('record', p_record)
  );
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'dispatch_notification_edge_function(%) failed: %', p_function_name, SQLERRM;
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_notification_edge_function(text, jsonb) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.notify_push_service()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.dispatch_notification_edge_function('send-push', to_jsonb(NEW));
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_telegram_service()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.dispatch_notification_edge_function('telegram-bot', to_jsonb(NEW));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_notification_push ON public.user_notifications;
CREATE TRIGGER on_notification_push
  AFTER INSERT ON public.user_notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_push_service();

DROP TRIGGER IF EXISTS on_notification_telegram ON public.user_notifications;
CREATE TRIGGER on_notification_telegram
  AFTER INSERT ON public.user_notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_telegram_service();
