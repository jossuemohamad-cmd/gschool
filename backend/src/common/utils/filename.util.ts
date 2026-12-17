/**
 * Normaliza partes de nome para ficheiros PDF/Excel, removendo acentos e caracteres inválidos no Windows.
 */
export function sanitizeFilenamePart(value: string | null | undefined, fallback = ''): string {
  const cleaned = String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

  return cleaned || fallback;
}

export function buildDocumentFilename(
  parts: Array<string | number | null | undefined>,
  ext: 'pdf' | 'xlsx' = 'pdf',
): string {
  const normalized = parts
    .map((part) => sanitizeFilenamePart(part === null || part === undefined ? '' : String(part)))
    .filter(Boolean);

  const base = normalized.length > 0 ? normalized.join('-') : 'Documento-Holding';
  return `${base}.${ext}`;
}
