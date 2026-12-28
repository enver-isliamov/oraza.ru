-- Add format checks for optional CloudTips payment URLs on help_requests and meetings.
-- Constraints use NOT VALID so existing rows do not block deployment, while all new
-- INSERT and UPDATE operations are validated immediately.

ALTER TABLE public.help_requests
  ADD COLUMN IF NOT EXISTS cloudtips_url text;

ALTER TABLE public.meetings
  ADD COLUMN IF NOT EXISTS fund_cloudtips_url text;

ALTER TABLE public.help_requests
  DROP CONSTRAINT IF EXISTS help_requests_cloudtips_url_check;

ALTER TABLE public.help_requests
  ADD CONSTRAINT help_requests_cloudtips_url_check
  CHECK (
    cloudtips_url IS NULL
    OR btrim(cloudtips_url) = ''
    OR (
      char_length(cloudtips_url) <= 500
      AND cloudtips_url ~* '^https://pay\.cloudtips\.ru/[^\s<>''"\\]+$'
    )
  ) NOT VALID;

ALTER TABLE public.meetings
  DROP CONSTRAINT IF EXISTS meetings_fund_cloudtips_url_check;

ALTER TABLE public.meetings
  ADD CONSTRAINT meetings_fund_cloudtips_url_check
  CHECK (
    fund_cloudtips_url IS NULL
    OR btrim(fund_cloudtips_url) = ''
    OR (
      char_length(fund_cloudtips_url) <= 500
      AND fund_cloudtips_url ~* '^https://pay\.cloudtips\.ru/[^\s<>''"\\]+$'
    )
  ) NOT VALID;

-- Rollback:
-- ALTER TABLE public.help_requests DROP CONSTRAINT IF EXISTS help_requests_cloudtips_url_check;
-- ALTER TABLE public.meetings DROP CONSTRAINT IF EXISTS meetings_fund_cloudtips_url_check;
