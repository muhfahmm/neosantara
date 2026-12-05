/**
 * Utilitas pemformatan angka & mata uang berbasis Intl.NumberFormat
 * yang selalu mengikuti locale aktif pengguna (tidak hardcode 'id-ID').
 */

export function normalizeIntlLocale(language?: string | null): string {
  if (!language) return 'id-ID';
  const norm = language.trim();
  if (norm === 'id') return 'id-ID';
  if (norm === 'en') return 'en-US';
  if (norm === 'zh' || norm === 'zh-CN') return 'zh-CN';
  if (norm === 'ja') return 'ja-JP';
  if (norm === 'ko') return 'ko-KR';
  if (norm === 'ar') return 'ar-SA';
  if (norm === 'de') return 'de-DE';
  if (norm === 'es') return 'es-ES';
  return norm;
}

export function formatLocalizedNumber(value: number, language?: string | null): string {
  if (!Number.isFinite(value)) return '0';
  try {
    return new Intl.NumberFormat(normalizeIntlLocale(language)).format(value);
  } catch {
    return String(value);
  }
}

export function formatIdrCurrency(amount: number, language?: string | null): string {
  const formatted = formatLocalizedNumber(Math.round(amount), language);
  return `Rp ${formatted}`;
}

export function getLocalizedDayUnit(language?: string | null): string {
  switch ((language || 'id').trim()) {
    case 'zh-CN':
    case 'zh':
      return '天';
    case 'ja':
      return '日';
    case 'ko':
      return '일';
    case 'en':
      return 'days';
    case 'es':
      return 'días';
    case 'de':
      return 'Tage';
    case 'ar':
      return 'أيام';
    default:
      return 'hari';
  }
}

export function getLocalizedCountUnit(language?: string | null): string {
  switch ((language || 'id').trim()) {
    case 'zh-CN':
    case 'zh':
      return '个';
    case 'ja':
      return '基';
    case 'ko':
      return '개';
    case 'en':
      return 'units';
    case 'es':
      return 'unidades';
    case 'de':
      return 'Einheiten';
    case 'ar':
      return 'وحدة';
    default:
      return 'unit';
  }
}
