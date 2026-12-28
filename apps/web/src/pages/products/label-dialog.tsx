import { Printer } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Field } from '@/components/form';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import {
  LABEL_FONT,
  LABEL_HEIGHT,
  LABEL_WIDTH,
  layoutLabel,
  measureBoldText,
  type LabelLayout,
} from '@/lib/product-label';
import type { Product } from '@/lib/types';

const MAX_COPIES = 200;

/**
 * Only in the page while the dialog is open: prints one label per page, at the exact paper size,
 * and hides the rest of the app. The sheet is slightly shorter than the page so that rounding
 * never produces a blank label.
 */
const PRINT_CSS = `
.label-sheet { display: none; }
@media print {
  @page { size: ${LABEL_WIDTH}mm ${LABEL_HEIGHT}mm; margin: 0; }
  html, body {
    margin: 0 !important; padding: 0 !important; min-width: 0 !important; min-height: 0 !important;
    overflow: visible !important; background: #fff !important;
  }
  body > *:not(.label-sheet) { display: none !important; }
  .label-sheet { display: block; }
  .label-sheet > svg {
    display: block; width: ${LABEL_WIDTH}mm; height: ${LABEL_HEIGHT - 0.1}mm; break-inside: avoid;
  }
  .label-sheet > svg + svg { break-before: page; }
}`;

export function ProductLabelButton({ product }: { product: Product }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Printer /> Imprimir etiqueta
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <LabelForm product={product} />
      </DialogContent>
    </Dialog>
  );
}

function LabelForm({ product }: { product: Product }) {
  const [name, setName] = useState(product.name);
  const [copies, setCopies] = useState('1');
  const layout = layoutLabel(name, product.sku, measureBoldText);
  const count = Number(copies);
  const validCopies = Number.isInteger(count) && count >= 1 && count <= MAX_COPIES;
  const canPrint = validCopies && layout.lines.length > 0;
  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (canPrint) window.print();
      }}
    >
      <DialogHeader>
        <DialogTitle>Imprimir etiqueta</DialogTitle>
        <DialogDescription>
          Etiqueta térmica de {LABEL_WIDTH} × {LABEL_HEIGHT} mm.
        </DialogDescription>
      </DialogHeader>
      <LabelSvg layout={layout} className="w-full rounded-md border bg-white" />
      <Field
        label="Nome na etiqueta"
        hint={
          layout.truncated
            ? 'O nome não cabe inteiro na etiqueta. Encurte o texto.'
            : 'Use Enter para escolher onde quebrar a linha. O nome do produto não muda.'
        }
      >
        {(p) => <Textarea {...p} rows={2} value={name} onChange={(e) => setName(e.target.value)} />}
      </Field>
      <Field
        label="Quantidade de etiquetas"
        error={validCopies ? undefined : `Informe um número de 1 a ${MAX_COPIES}.`}
      >
        {(p) => (
          <Input
            {...p}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_COPIES}
            value={copies}
            onChange={(e) => setCopies(e.target.value)}
          />
        )}
      </Field>
      <p className="text-xs text-muted-foreground">
        Na janela de impressão, escolha a impressora térmica, papel 50 × 20 mm, margens
        &quot;Nenhuma&quot; e escala 100%.
      </p>
      <DialogFooter>
        <Button type="submit" disabled={!canPrint}>
          <Printer /> Imprimir
        </Button>
      </DialogFooter>
      {createPortal(
        <div className="label-sheet" aria-hidden>
          <style>{PRINT_CSS}</style>
          {canPrint &&
            Array.from({ length: count }, (_, i) => <LabelSvg key={i} layout={layout} />)}
        </div>,
        document.body,
      )}
    </form>
  );
}

function LabelSvg({ layout, className }: { layout: LabelLayout; className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${LABEL_WIDTH} ${LABEL_HEIGHT}`}
      className={className}
      role="img"
      aria-label="Prévia da etiqueta"
    >
      <g fill="#000" textAnchor="middle" fontFamily={LABEL_FONT} fontWeight="bold">
        {layout.lines.map((line, i) => (
          <text key={i} x={LABEL_WIDTH / 2} y={line.y} fontSize={line.size}>
            {line.text}
          </text>
        ))}
      </g>
    </svg>
  );
}
