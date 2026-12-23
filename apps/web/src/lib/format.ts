import { Decimal } from '@filametris/calc-engine';

type Num = string | number | null | undefined;

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const brl4 = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

function toNumber(v: Num): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Rounds half-up with decimal precision before formatting (avoids binary float surprises). */
function rounded(v: Num, decimals: number): number | null {
  if (v === null || v === undefined || v === '') return null;
  try {
    return new Decimal(String(v)).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toNumber();
  } catch {
    return toNumber(v);
  }
}

/** R$ 1.234,56 */
export function formatMoney(v: Num, empty = '—'): string {
  const n = rounded(v, 2);
  return n === null ? empty : brl.format(n);
}

/** Small unit costs (price per gram, per hour): up to 4 decimals. */
export function formatUnitCost(v: Num, empty = '—'): string {
  const n = rounded(v, 4);
  return n === null ? empty : brl4.format(n);
}

export function formatNumber(v: Num, maxDecimals = 2, empty = '—'): string {
  const n = rounded(v, maxDecimals);
  return n === null
    ? empty
    : n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: maxDecimals });
}

export function formatPercent(v: Num, maxDecimals = 2, empty = '—'): string {
  const n = rounded(v, maxDecimals);
  return n === null ? empty : `${formatNumber(n, maxDecimals)}%`;
}

/** Fraction (0.3) → "30%". */
export function formatFraction(v: Num, empty = '—'): string {
  const n = toNumber(v);
  return n === null ? empty : formatPercent(n * 100, 1);
}

/** "2026-12-16" → "16/12/2026" (no timezone shift). */
export function formatDate(v: string | null | undefined, empty = '—'): string {
  if (!v) return empty;
  const [y, m, d] = v.slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : empty;
}

export function formatDateTime(v: string | null | undefined, empty = '—'): string {
  if (!v) return empty;
  const date = new Date(v);
  return Number.isNaN(date.getTime())
    ? empty
    : date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

/** Minutes → "2 h 05 min". */
export function formatMinutes(v: Num, empty = '—'): string {
  const n = toNumber(v);
  if (n === null) return empty;
  const total = Math.round(n);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return `${h} h ${String(m).padStart(2, '0')} min`;
}

export function formatHours(v: Num, empty = '—'): string {
  const n = toNumber(v);
  return n === null ? empty : formatMinutes(n * 60);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${formatNumber(bytes / 1024, 1)} KB`;
  return `${formatNumber(bytes / 1024 / 1024, 1)} MB`;
}

/**
 * API decimal string → value for a form input in pt-BR ("5.0000" → "5", "99.90" → "99,9").
 * Keeps full precision; only trailing zeros are removed.
 */
export function toInput(v: Num): string {
  if (v === null || v === undefined || v === '') return '';
  let s = String(v);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s.replace('.', ',');
}

/** Money for inputs: always 2 decimals ("99.9" → "99,90"). */
export function toMoneyInput(v: Num): string {
  if (v === null || v === undefined || v === '') return '';
  const n = rounded(v, 2);
  return n === null ? '' : n.toFixed(2).replace('.', ',');
}

/** User input ("1.234,5" or "1234.5") → "1234.5" or null when not a number. */
export function parseDecimal(v: string | null | undefined): string | null {
  if (v === null || v === undefined) return null;
  let s = v.trim().replace(/\s/g, '');
  if (s === '') return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? s : null;
}

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function monthRange(date = new Date()): { from: string; to: string } {
  const y = date.getFullYear();
  const m = date.getMonth();
  const last = new Date(y, m + 1, 0).getDate();
  const mm = String(m + 1).padStart(2, '0');
  return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(last).padStart(2, '0')}` };
}
