/** Layout of the 50 × 20 mm thermal label. Every measure is in millimetres. */
export const LABEL_WIDTH = 50;
export const LABEL_HEIGHT = 20;
export const LABEL_FONT = 'Arial, Helvetica, sans-serif';

const MARGIN = 2;
const TEXT_WIDTH = LABEL_WIDTH - 2 * MARGIN;
const NAME_SIZE = 2.8;
/** Below this, 203 dpi thermal printers no longer print readable text. */
const NAME_MIN_SIZE = 1.8;
const SKU_SIZE = 3.85;
const SKU_BASELINE = 15.4;
const LINE_HEIGHT = 1.25;
/** Distance from the middle of a line to its baseline, relative to the font size. */
const BASELINE_SHIFT = 0.35;

/** Width of a bold text with font size 1. */
export type MeasureText = (text: string) => number;

export interface LabelLine {
  text: string;
  size: number;
  /** Baseline position from the top. */
  y: number;
}

export interface LabelLayout {
  lines: LabelLine[];
  /** The name did not fit even at the smallest size and was cut. */
  truncated: boolean;
}

/** Greedy wrap. Line breaks in the text are kept; words wider than a line are split. */
function wrap(text: string, maxWidth: number, measure: MeasureText): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (measure(candidate) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      for (const char of word) {
        if (line && measure(line + char) > maxWidth) {
          lines.push(line);
          line = '';
        }
        line += char;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function ellipsize(text: string, maxWidth: number, measure: MeasureText): string {
  let cut = text;
  while (cut && measure(`${cut}…`) > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** Name on top (shrinks until it fits) and SKU below, both centred. */
export function layoutLabel(name: string, sku: string | null, measure: MeasureText): LabelLayout {
  const area = sku ? { middle: 6.4, height: 10 } : { middle: LABEL_HEIGHT / 2, height: 16 };
  const hasLongWord = (size: number) =>
    name.split(/\s+/).some((word) => measure(word) > TEXT_WIDTH / size);
  const maxLines = (size: number) => Math.floor(area.height / (size * LINE_HEIGHT));

  let size = NAME_SIZE;
  let lines = wrap(name, TEXT_WIDTH / size, measure);
  while (size > NAME_MIN_SIZE && (lines.length > maxLines(size) || hasLongWord(size))) {
    size = Math.max(NAME_MIN_SIZE, size - 0.1);
    lines = wrap(name, TEXT_WIDTH / size, measure);
  }
  const truncated = lines.length > maxLines(size);
  if (truncated) {
    lines = lines.slice(0, maxLines(size));
    lines.push(ellipsize(lines.pop() ?? '', TEXT_WIDTH / size, measure));
  }

  const lineHeight = size * LINE_HEIGHT;
  const first = area.middle - ((lines.length - 1) * lineHeight) / 2 + size * BASELINE_SHIFT;
  const result = lines.map((text, i) => ({ text, size, y: first + i * lineHeight }));
  if (sku) {
    result.push({
      text: sku,
      size: Math.min(SKU_SIZE, TEXT_WIDTH / measure(sku)),
      y: SKU_BASELINE,
    });
  }
  return { lines: result, truncated };
}

let context: CanvasRenderingContext2D | null | undefined;

/** Measures with the browser's own font, so the wrap matches what is printed. */
export const measureBoldText: MeasureText = (text) => {
  context ??= document.createElement('canvas').getContext('2d');
  if (!context) return text.length * 0.6;
  context.font = `bold 100px ${LABEL_FONT}`;
  return context.measureText(text).width / 100;
};
