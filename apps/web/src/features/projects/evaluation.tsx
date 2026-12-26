import type { ProjectEvaluation } from '@filametris/calc-engine';
import { AlertTriangle, TrendingDown } from 'lucide-react';
import { Stat } from '@/components/page';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  formatFraction,
  formatHours,
  formatMoney,
  formatNumber,
  formatPercent,
} from '@/lib/format';
import { COST_KEY_LABELS, PROFILE_KIND_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

const COST_ORDER = [
  'filament',
  'energy',
  'depreciation',
  'maintenance',
  'labor',
  'supplies',
  'packaging',
  'additional',
] as const;

/** Production cost summary + breakdown. */
export function CostSummary({
  evaluation,
  compact,
}: {
  evaluation: ProjectEvaluation;
  compact?: boolean;
}) {
  const c = evaluation.cost;
  const total = Number(c.costs.total) || 1;
  const rows = [
    ...COST_ORDER.map((k) => ({ key: k, value: c.costs[k] })),
    { key: 'failure', value: c.costs.failure },
  ];
  return (
    <div className="grid gap-4">
      <dl className="grid grid-cols-2 gap-3 min-[25rem]:grid-cols-3">
        <Stat
          className="col-span-2 min-[25rem]:col-span-1"
          label="Custo total do lote"
          value={<span className="text-lg">{formatMoney(c.costs.total)}</span>}
        />
        <Stat
          label="Por unidade"
          value={<span className="text-lg">{formatMoney(c.costs.perUnit)}</span>}
          hint={`${formatNumber(c.commercialUnits)} un.`}
        />
        <Stat
          label="Por peça"
          value={<span className="text-lg">{formatMoney(c.costs.perPiece)}</span>}
          hint={`${formatNumber(c.physicalPieces)} peças`}
        />
      </dl>
      <ul className="grid gap-1.5 text-sm">
        {rows.map((r) =>
          Number(r.value) === 0 && compact ? null : (
            <li key={r.key} className="grid grid-cols-[8rem_1fr_auto] items-center gap-2">
              <span className="text-muted-foreground">
                {COST_KEY_LABELS[r.key]}
                {r.key === 'failure' && (
                  <span className="text-xs"> ({formatPercent(c.failureRatePct)})</span>
                )}
              </span>
              <span className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                <span
                  className="block h-full rounded-full bg-primary/70"
                  style={{ width: `${Math.min(100, (Number(r.value) / total) * 100)}%` }}
                />
              </span>
              <span className="tabular text-right">{formatMoney(r.value)}</span>
            </li>
          ),
        )}
      </ul>
      <p className="text-xs text-muted-foreground">
        {formatNumber(c.totals.filamentGrams, 1)} g de filamento ·{' '}
        {formatHours(c.totals.printHours)} de impressão · {formatHours(c.totals.laborHours)} de mão
        de obra
      </p>
    </div>
  );
}

/** Suggested price per sales profile. */
export function PricingTable({
  evaluation,
  primaryProfileId,
}: {
  evaluation: ProjectEvaluation;
  primaryProfileId?: string | null;
}) {
  if (!evaluation.pricing.length)
    return (
      <p className="text-sm text-muted-foreground">
        Nenhum perfil de venda ativo. Cadastre em Configurações.
      </p>
    );
  return (
    <div className="grid gap-2">
      {evaluation.pricing.map((p) => (
        <div
          key={p.id}
          className={cn(
            'rounded-lg border p-3',
            p.id === primaryProfileId && 'border-primary/50 bg-primary/5',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
              {p.name}
              <Badge variant="outline">{PROFILE_KIND_LABELS[p.kind]}</Badge>
              {p.id === primaryProfileId && <Badge>Principal</Badge>}
            </p>
            {p.ok && (
              <p className="tabular shrink-0 text-lg font-semibold">
                {formatMoney(p.result.unitPrice)}
                <span className="text-xs font-normal text-muted-foreground"> /un.</span>
              </p>
            )}
          </div>
          {p.ok ? (
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
              <Stat label="Lucro por unidade" value={formatMoney(p.result.unitProfit)} />
              <Stat label="Margem real" value={formatFraction(p.result.effectiveMargin)} />
              <Stat
                label="Taxas + impostos/un."
                value={formatMoney(Number(p.result.feeAmount) + Number(p.result.taxAmount))}
              />
              <Stat
                label="Preço mínimo"
                value={formatMoney(p.result.minimumPrice)}
                hint="lucro zero"
              />
              <Stat label="Receita do lote" value={formatMoney(p.result.totalRevenue)} />
              <Stat label="Lucro do lote" value={formatMoney(p.result.totalProfit)} />
              <Stat label="Margem desejada" value={formatPercent(p.result.marginPct)} />
              <Stat
                label="Markup"
                value={p.result.markup ? `${formatNumber(p.result.markup, 2)}×` : '—'}
              />
            </dl>
          ) : (
            <p className="mt-1 flex items-start gap-1.5 text-xs text-destructive">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              {p.error.message}
            </p>
          )}
          {p.ok && p.result.isLoss && (
            <p className="mt-1 flex items-center gap-1 text-xs text-destructive">
              <TrendingDown className="size-3.5" /> Prejuízo com este preço.
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

export function EvaluationCards({
  evaluation,
  primaryProfileId,
}: {
  evaluation: ProjectEvaluation;
  primaryProfileId?: string | null;
}) {
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Custo de produção</CardTitle>
        </CardHeader>
        <CardContent>
          <CostSummary evaluation={evaluation} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Preço sugerido por canal</CardTitle>
        </CardHeader>
        <CardContent>
          <PricingTable evaluation={evaluation} primaryProfileId={primaryProfileId} />
        </CardContent>
      </Card>
    </>
  );
}
