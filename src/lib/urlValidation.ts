export const ALLOWED_PAYMENT_HOSTS = new Set(['pay.cloudtips.ru']);
export const ALLOWED_OFFICIAL_SUPPORT_HOSTS = new Set([
  'pay.cloudtips.ru',
  'yookassa.ru',
  'yoomoney.ru',
  'pay.cloudpayments.ru',
  'boosty.to',
  'qr.nspk.ru',
  'tbank.ru',
  'www.tbank.ru',
  'buymeacoffee.com',
  'ko-fi.com',
  'patreon.com',
  'www.patreon.com',
  't.me',
]);
export const MAX_PAYMENT_URL_LENGTH = 500;

function normalizeAllowedHttpsUrl(
  raw: string | null | undefined,
  allowedHosts: Set<string> | null
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_PAYMENT_URL_LENGTH) return null;
  if (/\s/.test(trimmed)) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!host) return null;
    if (allowedHosts && !allowedHosts.has(host)) return null;
    if (parsed.username !== '' || parsed.password !== '') return null;
    if (parsed.port !== '') return null;
    if (allowedHosts && parsed.pathname.length <= 1) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizePaymentUrl(raw?: string | null): string | null {
  return normalizeAllowedHttpsUrl(raw, ALLOWED_PAYMENT_HOSTS);
}

export function isValidOptionalPaymentUrl(raw?: string | null): boolean {
  if (!raw || raw.trim() === '') return true;
  return normalizePaymentUrl(raw) !== null;
}

export function getSafePaymentUrl(raw?: string | null): string | null {
  return normalizePaymentUrl(raw);
}

export function normalizeSupportUrl(raw?: string | null): string | null {
  return normalizeAllowedHttpsUrl(raw, ALLOWED_OFFICIAL_SUPPORT_HOSTS);
}

export function isValidOptionalSupportUrl(raw?: string | null): boolean {
  if (!raw || raw.trim() === '') return true;
  return normalizeSupportUrl(raw) !== null;
}

export function getSafeSupportUrl(raw?: string | null): string | null {
  return normalizeSupportUrl(raw);
}

export function normalizeProofUrl(raw?: string | null): string | null {
  return normalizeAllowedHttpsUrl(raw, null);
}

export function isValidOptionalProofUrl(raw?: string | null): boolean {
  if (!raw || raw.trim() === '') return true;
  return normalizeProofUrl(raw) !== null;
}
