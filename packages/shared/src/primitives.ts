import { z } from 'zod';

const DECIMAL_RE = /^-?\d+(\.\d+)?$/;

function normalizeDecimal(value: unknown): unknown {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : value;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    // Accept "1.234,56" (pt-BR) and "1234,56" as well as "1234.56".
    if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(trimmed)) {
      return trimmed.replace(/\./g, '').replace(',', '.');
    }
    return trimmed.replace(',', '.');
  }
  return value;
}

function decimalPlaces(value: string): number {
  const idx = value.indexOf('.');
  return idx === -1 ? 0 : value.length - idx - 1;
}

/** Compares two canonical decimal strings without floating point. */
function compareDecimal(a: string, b: string): number {
  const neg = (s: string) => s.startsWith('-');
  if (neg(a) !== neg(b)) return neg(a) ? -1 : 1;
  const sign = neg(a) ? -1 : 1;
  const [ai = '', af = ''] = a.replace('-', '').split('.');
  const [bi = '', bf = ''] = b.replace('-', '').split('.');
  const aInt = ai.replace(/^0+(?=\d)/, '');
  const bInt = bi.replace(/^0+(?=\d)/, '');
  if (aInt.length !== bInt.length) return (aInt.length > bInt.length ? 1 : -1) * sign;
  if (aInt !== bInt) return (aInt > bInt ? 1 : -1) * sign;
  const len = Math.max(af.length, bf.length);
  const afp = af.padEnd(len, '0');
  const bfp = bf.padEnd(len, '0');
  if (afp === bfp) return 0;
  return (afp > bfp ? 1 : -1) * sign;
}

export interface DecimalOptions {
  min?: string;
  max?: string;
  /** Exclusive upper bound. */
  lessThan?: string;
  /** Exclusive lower bound. */
  greaterThan?: string;
  maxDecimals?: number;
  integer?: boolean;
}

/**
 * Decimal value transported as a string (never a float). Accepts numbers and pt-BR commas
 * on input and always outputs a canonical "1234.56" string.
 */
export function decimal(opts: DecimalOptions = {}) {
  const { min = '0', max, lessThan, greaterThan, maxDecimals = 6, integer = false } = opts;
  return z.preprocess(
    normalizeDecimal,
    z
      .string({ error: 'Informe um número válido.' })
      .min(1, 'Campo obrigatório.')
      .refine((v) => DECIMAL_RE.test(v), 'Informe um número válido.')
      .refine((v) => !integer || !v.includes('.') || /\.0+$/.test(v), 'Informe um número inteiro.')
      .refine(
        (v) => decimalPlaces(v) <= maxDecimals,
        `Use no máximo ${maxDecimals} casas decimais.`,
      )
      .refine(
        (v) => !DECIMAL_RE.test(v) || compareDecimal(v, min) >= 0,
        min === '0'
          ? 'O valor não pode ser negativo.'
          : `O valor mínimo é ${min.replace('.', ',')}.`,
      )
      .refine(
        (v) => !greaterThan || !DECIMAL_RE.test(v) || compareDecimal(v, greaterThan) > 0,
        `O valor precisa ser maior que ${greaterThan?.replace('.', ',')}.`,
      )
      .refine(
        (v) => !max || !DECIMAL_RE.test(v) || compareDecimal(v, max) <= 0,
        `O valor máximo é ${max?.replace('.', ',')}.`,
      )
      .refine(
        (v) => !lessThan || !DECIMAL_RE.test(v) || compareDecimal(v, lessThan) < 0,
        `O valor precisa ser menor que ${lessThan?.replace('.', ',')}.`,
      )
      .transform((v) => (integer ? v.replace(/\.0+$/, '') : v)),
  );
}

/** Same as `decimal` but empty values become null. */
export function optionalDecimal(opts: DecimalOptions = {}) {
  return z.preprocess((v) => (v === '' || v === undefined ? null : v), decimal(opts).nullable());
}

export const money = (opts: DecimalOptions = {}) =>
  decimal({ maxDecimals: 2, max: '999999999999.99', ...opts });
export const optionalMoney = (opts: DecimalOptions = {}) =>
  optionalDecimal({ maxDecimals: 2, max: '999999999999.99', ...opts });
/** Unit costs and hourly rates keep more decimals (e.g. R$/g). */
export const unitCost = (opts: DecimalOptions = {}) =>
  decimal({ maxDecimals: 6, max: '999999999999', ...opts });
export const optionalUnitCost = (opts: DecimalOptions = {}) =>
  optionalDecimal({ maxDecimals: 6, max: '999999999999', ...opts });
/** Percent as typed by the user (14.5 = 14.5%). */
export const percent = (opts: DecimalOptions = {}) =>
  decimal({ maxDecimals: 4, max: '100', ...opts });
export const optionalPercent = (opts: DecimalOptions = {}) =>
  optionalDecimal({ maxDecimals: 4, max: '100', ...opts });
export const quantity = (opts: DecimalOptions = {}) =>
  decimal({ maxDecimals: 4, max: '9999999999', ...opts });
export const optionalQuantity = (opts: DecimalOptions = {}) =>
  optionalDecimal({ maxDecimals: 4, max: '9999999999', ...opts });

export const uuid = () => z.uuid({ error: 'Identificador inválido.' });
export const optionalUuid = () =>
  z.preprocess(
    (v) => (v === '' || v === undefined ? null : v),
    z.uuid({ error: 'Identificador inválido.' }).nullable(),
  );

/** Free text, trimmed; empty → null. */
export const optionalText = (max = 2000) =>
  z.preprocess(
    (v) =>
      typeof v === 'string' ? (v.trim() === '' ? null : v.trim()) : v === undefined ? null : v,
    z.string().max(max, `Use no máximo ${max} caracteres.`).nullable(),
  );

export const requiredText = (max = 200, label = 'Campo') =>
  z
    .string({ error: `${label} é obrigatório.` })
    .trim()
    .min(1, `${label} é obrigatório.`)
    .max(max, `Use no máximo ${max} caracteres.`);

export const optionalUrl = () =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v === undefined ? null : v),
    z
      .url({ error: 'Informe um link válido (https://...).', protocol: /^https?$/ })
      .max(2000)
      .nullable(),
  );

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Business date (YYYY-MM-DD). */
export const isoDate = () =>
  z
    .string({ error: 'Informe uma data válida.' })
    .regex(ISO_DATE_RE, 'Informe uma data válida.')
    .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), 'Informe uma data válida.');

export const optionalIsoDate = () =>
  z.preprocess((v) => (v === '' || v === undefined ? null : v), isoDate().nullable());

export const hexColor = () =>
  z.preprocess(
    (v) => (v === '' || v === undefined ? null : v),
    z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, 'Use o formato #RRGGBB.')
      .nullable(),
  );

/** 3-letter code used in SKUs (category, color). Lowercase and accents are normalized. */
export const skuCode = () =>
  z.preprocess(
    (v) =>
      typeof v === 'string'
        ? v
            .trim()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toUpperCase()
        : v,
    z.string({ error: 'Informe o código.' }).regex(/^[A-Z]{3}$/, 'Use exatamente 3 letras (A–Z).'),
  );

export const booleanish = () =>
  z.preprocess((v) => (v === 'true' ? true : v === 'false' ? false : v), z.boolean());
