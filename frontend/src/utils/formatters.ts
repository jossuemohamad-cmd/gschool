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
