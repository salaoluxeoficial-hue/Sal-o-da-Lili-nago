export function formatDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function isValidWhatsAppNumber(phoneNumber: string): boolean {
  const digits = formatDigits(phoneNumber);
  return digits.length >= 10 && digits.length <= 15;
}

export function buildWhatsAppUrl(
  phoneNumber: string,
  defaultMessage?: string
): string | null {
  const digits = formatDigits(phoneNumber);
  if (digits.length < 10 || digits.length > 15) {
    return null;
  }

  const normalized =
    digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;

  const trimmedMsg = (defaultMessage ?? '').trim();
  if (!trimmedMsg) {
    return `https://wa.me/${normalized}`;
  }
  return `https://wa.me/${normalized}?text=${encodeURIComponent(trimmedMsg)}`;
}

export function formatWhatsAppDisplay(phoneNumber: string): string {
  const digits = formatDigits(phoneNumber);
  if (!digits) return '';
  const local = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return phoneNumber;
}

export function normalizeExternalUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return null;
  }

  const candidate =
    lower.startsWith('http://') || lower.startsWith('https://')
      ? trimmed
      : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}
