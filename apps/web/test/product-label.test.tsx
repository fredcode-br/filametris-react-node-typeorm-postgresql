import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LABEL_HEIGHT, layoutLabel } from '../src/lib/product-label';
import type { Product } from '../src/lib/types';
import { ProductLabelButton } from '../src/pages/products/label-dialog';

const NAME = 'Kit Trava Filtro De Combustível Ranger 2014/2022';
const measure = (text: string) => text.length * 0.5;
const texts = (name: string, sku: string | null = 'AUT0001COL') =>
  layoutLabel(name, sku, measure).lines.map((l) => l.text);

afterEach(() => vi.restoreAllMocks());

describe('layoutLabel', () => {
  it('wraps the name and puts the SKU last, in a larger font', () => {
    const { lines, truncated } = layoutLabel(NAME, 'AUT0001COL', measure);
    expect(lines.map((l) => l.text)).toEqual([
      'Kit Trava Filtro De Combustível',
      'Ranger 2014/2022',
      'AUT0001COL',
    ]);
    expect(lines[2]!.size).toBeGreaterThan(lines[0]!.size);
    expect(truncated).toBe(false);
  });

  it('keeps manual line breaks and ignores empty lines', () => {
    expect(texts('Vaso\n\nGrande')).toEqual(['Vaso', 'Grande', 'AUT0001COL']);
  });

  it('shrinks long names and cuts only what cannot fit', () => {
    const long = layoutLabel(`${NAME} ${NAME}`, 'AUT0001COL', measure);
    expect(long.truncated).toBe(false);
    const huge = layoutLabel(`${NAME} `.repeat(10), 'AUT0001COL', measure);
    expect(huge.truncated).toBe(true);
    expect(huge.lines.at(-2)!.text).toMatch(/…$/);
    for (const { lines } of [long, huge]) {
      for (const line of lines) {
        expect(measure(line.text) * line.size).toBeLessThanOrEqual(46.001);
        expect(line.y - line.size).toBeGreaterThan(0);
        expect(line.y).toBeLessThan(LABEL_HEIGHT);
      }
    }
  });

  it('works without a SKU', () => {
    expect(texts('Vaso', null)).toEqual(['Vaso']);
  });
});

describe('ProductLabelButton', () => {
  it('prints one label per copy', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    render(<ProductLabelButton product={{ name: NAME, sku: 'AUT0001COL' } as Product} />);
    await userEvent.click(screen.getByRole('button', { name: 'Imprimir etiqueta' }));
    const copies = screen.getByLabelText('Quantidade de etiquetas');
    await userEvent.clear(copies);
    expect(screen.getByRole('button', { name: 'Imprimir' })).toBeDisabled();
    await userEvent.type(copies, '3');
    expect(document.querySelectorAll('.label-sheet > svg')).toHaveLength(3);
    await userEvent.click(screen.getByRole('button', { name: 'Imprimir' }));
    expect(print).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });
});
