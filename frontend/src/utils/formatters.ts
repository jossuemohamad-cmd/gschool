/**
 * Formata valores monetários no padrão de Moçambique: "12.500,00 MT"
 */
export function formatCurrencyMT(value: number | string | null | undefined): string {
  const numeric = typeof value === 'string' ? Number.parseFloat(value) : (value ?? 0);
  const safeValue = Number.isFinite(numeric) ? numeric : 0;

  const [integerPart, decimalPart] = safeValue.toFixed(2).split('.');
  const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  return `${formattedInteger},${decimalPart} MT`;
}

/**
 * Formata datas no padrão PT-MZ: "DD/MM/AAAA"
 */
export function formatDateMZ(dateInput: Date | string | null | undefined): string {
  if (!dateInput) {
    return '—';
  }
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();

  return `${day}/${month}/${year}`;
}

/**
 * Formata data e hora exactas no padrão PT-MZ: "DD/MM/AAAA HH:mm"
 */
export function formatDateTimeMZ(dateInput: Date | string | null | undefined): string {
  if (!dateInput) {
    return '—';
  }
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const mins = String(date.getMinutes()).padStart(2, '0');

  return `${day}/${month}/${year} ${hours}:${mins}`;
}

/**
 * Formata NUIT moçambicano (9 dígitos)
 */
export function formatNUIT(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }
  const digits = value.replace(/\D/g, '').slice(0, 9);
  if (digits.length !== 9) {
    return value.trim();
  }
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 9)}`;
}

/**
 * Normaliza e formata número de BI (Bilhete de Identidade)
 */
export function formatBI(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }
  return value.trim().toUpperCase();
}

const MONTH_SHORT_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

/**
 * Formata mês "AAAA-MM" para rótulo curto PT: "Dez 26"
 */
export function formatMonthLabel(ym: string): string {
  const parts = ym.split('-');
  if (parts.length !== 2) return ym;
  const m = Number.parseInt(parts[1], 10);
  if (Number.isNaN(m) || m < 1 || m > 12) return ym;
  return `${MONTH_SHORT_PT[m - 1]} ${parts[0].slice(2)}`;
}

/**
 * Extrai iniciais (2 letras) de um nome para avatares
 */
export function getInitials(name: string, fallback = 'GH'): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return fallback;
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}
