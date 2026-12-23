import { describe, expect, it } from 'vitest';
import {
  formatSku,
  productCategorySchema,
  productColorSchema,
  skuCode,
  suggestCode,
} from '../src/index.js';

describe('SKU', () => {
  it('formats category code + 4-digit number + color code', () => {
    expect(formatSku('INF', 1, 'COL')).toBe('INF0001COL');
    expect(formatSku('DEC', 123, 'PRE')).toBe('DEC0123PRE');
    expect(formatSku('DEC', 12345, 'PRE')).toBe('DEC12345PRE');
  });

  it('suggests codes from names without accents', () => {
    expect(suggestCode('Informática')).toBe('INF');
    expect(suggestCode('Ímãs')).toBe('IMA');
    expect(suggestCode('3D Arte')).toBe('DAR');
  });

  it('normalizes and validates 3-letter codes', () => {
    expect(skuCode().parse(' inf ')).toBe('INF');
    expect(skuCode().parse('ção')).toBe('CAO');
    expect(skuCode().safeParse('IN').success).toBe(false);
    expect(skuCode().safeParse('IN1').success).toBe(false);
  });

  it('requires a code on main categories only', () => {
    expect(productCategorySchema.safeParse({ name: 'Informática' }).success).toBe(false);
    expect(productCategorySchema.parse({ name: 'Informática', code: 'inf' }).code).toBe('INF');
    const sub = productCategorySchema.parse({
      name: 'Mouses',
      parentId: '0b9f1c56-4f5e-4c1a-9a4e-0d9a3f6b2c11',
      code: 'MOU',
    });
    expect(sub.code).toBeNull();
    expect(productColorSchema.parse({ name: 'Colorido', code: 'col' }).code).toBe('COL');
  });
});
