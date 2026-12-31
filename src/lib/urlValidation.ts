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

const DONOR_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DONOR_CODE_RE = /^ORAZA-[A-Z0-9]{4,12}$/;

export function formatDonorCode(userId?: string | null): string | null {
  if (!userId) return null;
  const trimmed = userId.trim();
  if (!DONOR_UUID_RE.test(trimmed)) return null;
  return `ORAZA-${trimmed.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

export function isCloudTipsUrl(raw?: string | null): boolean {
  const normalized = normalizeSupportUrl(raw);
  if (!normalized) return false;
  try {
    return new URL(normalized).hostname.toLowerCase() === 'pay.cloudtips.ru';
  } catch {
    return false;
  }
}

export function buildSupportPayUrl(
  baseUrl: string,
  options?: { amountRub?: number | null; invoiceId?: string | null }
): string {
  const normalized = normalizeSupportUrl(baseUrl) ?? baseUrl;
  if (!isCloudTipsUrl(normalized)) return normalized;
  try {
    const parsed = new URL(normalized);
    const rawAmount = options?.amountRub;
    if (typeof rawAmount === 'number' && Number.isFinite(rawAmount)) {
      const rounded = Math.round(rawAmount);
      if (rounded >= 50 && rounded <= 1_000_000) {
        parsed.searchParams.set('amount', String(rounded));
      }
    }
    const rawInvoice = options?.invoiceId?.trim().toUpperCase() ?? '';
    if (rawInvoice && DONOR_CODE_RE.test(rawInvoice)) {
      parsed.searchParams.set('invoiceid', rawInvoice);
    }
    return parsed.toString();
  } catch {
    return normalized;
  }
}

