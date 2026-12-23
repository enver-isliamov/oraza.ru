-- Server-side application settings (feature toggles) and pre-moderation trigger.

CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "App settings are viewable by everyone" ON public.app_settings;
CREATE POLICY "App settings are viewable by everyone"
  ON public.app_settings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can insert app settings" ON public.app_settings;
CREATE POLICY "Admins can insert app settings"
  ON public.app_settings FOR INSERT
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update app settings" ON public.app_settings;
CREATE POLICY "Admins can update app settings"
  ON public.app_settings FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete app settings" ON public.app_settings;
CREATE POLICY "Admins can delete app settings"
  ON public.app_settings FOR DELETE
  USING (public.is_admin());

GRANT SELECT ON public.app_settings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.app_settings TO authenticated;

INSERT INTO public.app_settings (key, value)
VALUES (
  'feature_toggles',
  '{"yardym": true, "meetings": true, "calendar": true, "rituals": true, "preModeration": false}'::jsonb
)
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.enforce_help_request_pre_moderation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_pre_moderation boolean := false;
BEGIN
  IF current_user IN ('anon', 'authenticated') AND NOT public.is_staff() THEN
    SELECT COALESCE((value->>'preModeration')::boolean, false)
      INTO v_pre_moderation
    FROM public.app_settings
    WHERE key = 'feature_toggles';

    IF COALESCE(v_pre_moderation, false) THEN
      NEW.status := 'pending';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_enforce_help_request_pre_moderation ON public.help_requests;
CREATE TRIGGER tr_enforce_help_request_pre_moderation
  BEFORE INSERT ON public.help_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_help_request_pre_moderation();

-- Rollback:
-- DROP TRIGGER IF EXISTS tr_enforce_help_request_pre_moderation ON public.help_requests;
-- DROP FUNCTION IF EXISTS public.enforce_help_request_pre_moderation();
-- DROP TABLE IF EXISTS public.app_settings;
