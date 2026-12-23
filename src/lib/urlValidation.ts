export const ALLOWED_PAYMENT_HOSTS = new Set(['pay.cloudtips.ru']);
export const MAX_PAYMENT_URL_LENGTH = 500;

export function normalizePaymentUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_PAYMENT_URL_LENGTH) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (!ALLOWED_PAYMENT_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    if (parsed.username !== '' || parsed.password !== '') return null;
    if (parsed.port !== '') return null;
    if (parsed.pathname.length <= 1) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isValidOptionalPaymentUrl(raw?: string | null): boolean {
  if (!raw || raw.trim() === '') return true;
  return normalizePaymentUrl(raw) !== null;
}

export function getSafePaymentUrl(raw?: string | null): string | null {
  return normalizePaymentUrl(raw);
}
