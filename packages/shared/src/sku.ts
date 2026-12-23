/**
 * Automatic product SKU: category code + sequential number in the category + color code,
 * with no separators. Example: category INF, first product, color COL → INF0001COL.
 * This is the only place that defines the format (used by the API and the web preview).
 */
export const SKU_NUMBER_DIGITS = 4;

export function formatSku(categoryCode: string, sequence: number, colorCode: string): string {
  return `${categoryCode}${String(sequence).padStart(SKU_NUMBER_DIGITS, '0')}${colorCode}`;
}

/** Suggests a 3-letter code from a name: "Informática" → "INF". */
export function suggestCode(name: string): string {
  const letters = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  return letters.slice(0, 3);
}
