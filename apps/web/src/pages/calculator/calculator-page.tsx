import { Decimal, wattsToKwhPerHour } from '@filametris/calc-engine';
import type { ProjectInput } from '@filametris/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Check, ClipboardCopy, Loader2, Save } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ErrorState, LoadingRows, PageHeader } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, NativeSelect } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CostSummary, PricingTable } from '@/features/projects/evaluation';
import { useReferenceData } from '@/features/projects/reference-data';
import { ResultBar } from '@/features/projects/result-bar';
import { useLiveEvaluation } from '@/features/projects/use-live-evaluation';
import { errorMessage, http } from '@/lib/api';
import {
  formatFraction,
  formatMoney,
  formatNumber,
  formatUnitCost,
  parseDecimal,
  todayIso,
} from '@/lib/format';
import type { ProjectSaveResult, ReferenceDataResponse } from '@/lib/types';

interface CalcState {
  units: string;
  pieces: string;
  filamentId: string;
  pricePerKg: string;
  printerId: string;
  watts: string;
  depreciationPerHour: string;
  maintenancePerHour: string;
  grams: string;
  hours: string;
  minutes: string;
  laborMinutesPerUnit: string;
  extraPerUnit: string;
  packagingId: string;
  marginPct: string;
  profileId: string;
}

const MANUAL = '__manual__';

function perGram(pricePerKg: string): string {
  const v = parseDecimal(pricePerKg);
  if (!v) return '';
  return new Decimal(v).div(1000).toString();
}

function kwh(watts: string): string {
  const v = parseDecimal(watts);
  if (!v) return '';
  return wattsToKwhPerHour(v).toString();
}

/** Converts the simplified calculator into a regular project (same schema and engine). */
export function toProjectInput(s: CalcState, name: string): ProjectInput {
  const manualFilament = s.filamentId === MANUAL;
  const manualPrinter = s.printerId === MANUAL;
  const minutes = (
    Number(parseDecimal(s.hours) ?? 0) * 60 +
    Number(parseDecimal(s.minutes) ?? 0)
  ).toString();
  return {
    name,
    productId: null,
    commercialUnits: s.units,
    physicalPieces: s.pieces || s.units,
    unitsPerOrder: 1,
    projectDate: todayIso(),
    notes: null,
    primaryProfileId: s.profileId || null,
    failureRatePct: null,
    laborCostPerHour: null,
    energyCostPerKwh: null,
    marginPct: s.marginPct || null,
    origin: 'quick_calculator',
    prints: [
      {
        filamentId: manualFilament ? null : s.filamentId || null,
        printerId: manualPrinter ? null : s.printerId || null,
        gramsPerCycle: s.grams,
        minutesPerCycle: minutes,
        cycles: '1',
        pricePerGramOverride: manualFilament ? perGram(s.pricePerKg) : null,
        powerKwhPerHourOverride: manualPrinter ? kwh(s.watts) : null,
        depreciationPerHourOverride: manualPrinter ? s.depreciationPerHour || '0' : null,
        maintenancePerHourOverride: manualPrinter ? s.maintenancePerHour || '0' : null,
      },
    ],
    labor: parseDecimal(s.laborMinutesPerUnit)
      ? [
          {
            kind: 'other',
            description: 'Mão de obra',
            minutes: s.laborMinutesPerUnit,
            scope: 'unit',
          },
        ]
      : [],
    supplies: [],
    packagings: s.packagingId ? [{ packagingId: s.packagingId, quantity: '1', scope: 'unit' }] : [],
    additionalCosts: parseDecimal(s.extraPerUnit)
      ? [
          {
            description: 'Insumos e extras',
            unitAmount: s.extraPerUnit,
            quantity: '1',
            scope: 'unit',
          },
        ]
      : [],
  } as ProjectInput;
}

export default function CalculatorPage() {
  const refs = useReferenceData();
  if (refs.error) return <ErrorState error={refs.error} onRetry={() => void refs.refetch()} />;
  if (!refs.data) return <LoadingRows rows={8} />;
  return <Calculator refs={refs.data} />;
}

function Calculator({ refs }: { refs: ReferenceDataResponse }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const firstActive = <T,>(rec: Record<string, T>, meta: Record<string, { archived: boolean }>) =>
    Object.keys(rec).find((id) => !meta[id]?.archived) ?? MANUAL;
  const [s, setS] = useState<CalcState>({
    units: '1',
    pieces: '',
    filamentId: firstActive(refs.filaments, refs.meta.filaments),
    pricePerKg: '',
    printerId: firstActive(refs.printers, refs.meta.printers),
    watts: '150',
    depreciationPerHour: '',
    maintenancePerHour: '',
    grams: '',
    hours: '',
    minutes: '',
    laborMinutesPerUnit: '',
    extraPerUnit: '',
    packagingId: '',
    marginPct: '',
    profileId: refs.defaults.directProfileId ?? '',
  });
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<CalcState>) => setS((prev) => ({ ...prev, ...patch }));
  const input = useMemo(() => toProjectInput(s, 'Cálculo rápido'), [s]);
  const live = useLiveEvaluation(input, refs);

  const summary = () => {
    if (live.state !== 'ok') return '';
    const c = live.evaluation.cost;
    const lines = [
      `Filametris · cálculo rápido`,
      `${formatNumber(c.commercialUnits)} unidade(s) · ${formatNumber(c.totals.filamentGrams, 1)} g · ${formatNumber(c.totals.printHours, 2)} h de impressão`,
      `Custo total: ${formatMoney(c.costs.total)} · por unidade: ${formatMoney(c.costs.perUnit)}`,
      ...live.evaluation.pricing.map((p) =>
        p.ok
          ? `${p.name}: ${formatMoney(p.result.unitPrice)}/un. · lucro ${formatMoney(p.result.unitProfit)} (${formatFraction(p.result.effectiveMargin)})`
          : `${p.name}: ${p.error.message}`,
      ),
    ];
    return lines.join('\n');
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summary());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Não foi possível copiar. Selecione o texto manualmente.');
    }
  };

  const [naming, setNaming] = useState<string | null>(null);
  const save = async (name: string) => {
    setSaving(true);
    try {
      const res = await http.post<ProjectSaveResult>('/projects', toProjectInput(s, name));
      await qc.invalidateQueries({ queryKey: ['projects'] });
      toast.success('Projeto criado. Ajuste os detalhes quando quiser.');
      navigate(`/projetos/${res.project.id}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
      setNaming(null);
    }
  };

  const field = (
    key: keyof CalcState,
    label: string,
    opts: { hint?: string; placeholder?: string; mode?: 'decimal' | 'numeric' } = {},
  ) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`calc-${key}`}>{label}</Label>
      <Input
        id={`calc-${key}`}
        inputMode={opts.mode ?? 'decimal'}
        placeholder={opts.placeholder}
        value={s[key]}
        onChange={(e) => set({ [key]: e.target.value })}
      />
      {opts.hint && <p className="text-xs text-muted-foreground">{opts.hint}</p>}
    </div>
  );

  const filaments = Object.entries(refs.filaments).filter(
    ([id]) => !refs.meta.filaments[id]?.archived,
  );
  const printers = Object.entries(refs.printers).filter(
    ([id]) => !refs.meta.printers[id]?.archived,
  );
  const packagings = Object.entries(refs.packagings).filter(
    ([id]) => !refs.meta.packagings[id]?.archived,
  );

  return (
    <>
      <PageHeader
        title="Calculadora rápida"
        description="Custo e preço em segundos, com o mesmo cálculo dos projetos. Nada é salvo até você pedir."
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Impressão</CardTitle>
              <CardDescription>Use os valores do fatiador para o lote todo.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="calc-filament">Filamento</Label>
                <NativeSelect
                  id="calc-filament"
                  value={s.filamentId}
                  onChange={(e) => set({ filamentId: e.target.value })}
                >
                  {filaments.map(([id, f]) => (
                    <option key={id} value={id}>
                      {f.name} · {formatUnitCost(f.pricePerGram)}/g
                    </option>
                  ))}
                  <option value={MANUAL}>Informar preço manualmente</option>
                </NativeSelect>
              </div>
              {s.filamentId === MANUAL ? (
                field('pricePerKg', 'Preço do filamento (R$/kg)', { placeholder: '120,00' })
              ) : (
                <div className="max-sm:hidden" />
              )}
              <div className="grid gap-1.5">
                <Label htmlFor="calc-printer">Impressora</Label>
                <NativeSelect
                  id="calc-printer"
                  value={s.printerId}
                  onChange={(e) => set({ printerId: e.target.value })}
                >
                  {printers.map(([id, p]) => (
                    <option key={id} value={id}>
                      {p.name}
                    </option>
                  ))}
                  <option value={MANUAL}>Informar valores manualmente</option>
                </NativeSelect>
              </div>
              {s.printerId === MANUAL ? (
                field('watts', 'Potência média (W)')
              ) : (
                <div className="max-sm:hidden" />
              )}
              {s.printerId === MANUAL && (
                <>
                  {field('depreciationPerHour', 'Depreciação (R$/h)', {
                    placeholder: '0,00',
                    hint: 'Valor da impressora ÷ horas de vida útil.',
                  })}
                  {field('maintenancePerHour', 'Manutenção (R$/h)', { placeholder: '0,00' })}
                </>
              )}
              {field('grams', 'Filamento usado (g)', { placeholder: '0' })}
              <div className="grid gap-1.5">
                <Label htmlFor="calc-hours">Tempo de impressão</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="calc-hours"
                    inputMode="numeric"
                    placeholder="0"
                    value={s.hours}
                    onChange={(e) => set({ hours: e.target.value })}
                    aria-label="Horas"
                  />
                  <span className="text-sm text-muted-foreground">h</span>
                  <Input
                    inputMode="numeric"
                    placeholder="0"
                    value={s.minutes}
                    onChange={(e) => set({ minutes: e.target.value })}
                    aria-label="Minutos"
                  />
                  <span className="text-sm text-muted-foreground">min</span>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Lote e extras</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              {field('units', 'Unidades produzidas', { mode: 'numeric' })}
              {field('pieces', 'Peças impressas', {
                mode: 'numeric',
                placeholder: s.units,
                hint: 'Vazio: igual às unidades.',
              })}
              {field('laborMinutesPerUnit', 'Mão de obra por unidade (min)', { placeholder: '0' })}
              {field('extraPerUnit', 'Insumos e extras por unidade (R$)', { placeholder: '0,00' })}
              <div className="grid gap-1.5">
                <Label htmlFor="calc-packaging">Embalagem por unidade</Label>
                <NativeSelect
                  id="calc-packaging"
                  value={s.packagingId}
                  onChange={(e) => set({ packagingId: e.target.value })}
                >
                  <option value="">Sem embalagem</option>
                  {packagings.map(([id, p]) => (
                    <option key={id} value={id}>
                      {p.name} · {formatMoney(p.unitCost)}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              {field('marginPct', 'Margem desejada (%)', {
                placeholder: formatNumber(refs.settings.baseMarginPct),
                hint: 'Vazio usa a margem padrão.',
              })}
            </CardContent>
          </Card>
        </div>
        <ResultBar
          targetId="resultado"
          evaluation={live.state === 'ok' ? live.evaluation : null}
          primaryProfileId={s.profileId}
        />
        <aside id="resultado" className="scroll-mt-16 lg:sticky lg:top-20 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle>Resultado</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-5">
              {live.state === 'ok' ? (
                <>
                  <CostSummary evaluation={live.evaluation} compact />
                  <PricingTable evaluation={live.evaluation} primaryProfileId={s.profileId} />
                </>
              ) : live.state === 'incomplete' ? (
                <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
                  Informe o filamento usado e o tempo de impressão para ver o custo.
                </p>
              ) : (
                <Loader2 className="size-5 animate-spin" />
              )}
              <div className="grid gap-2 min-[25rem]:grid-cols-2">
                <Button
                  variant="outline"
                  disabled={live.state !== 'ok'}
                  onClick={() => void copy()}
                >
                  {copied ? <Check /> : <ClipboardCopy />} {copied ? 'Copiado' : 'Copiar resumo'}
                </Button>
                <Button
                  disabled={live.state !== 'ok' || saving}
                  onClick={() =>
                    setNaming(`Cálculo rápido ${new Date().toLocaleDateString('pt-BR')}`)
                  }
                >
                  {saving ? <Loader2 className="animate-spin" /> : <Save />} Salvar como projeto
                </Button>
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>
      <Dialog open={naming !== null} onOpenChange={(o) => !o && setNaming(null)}>
        <DialogContent className="max-w-md">
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (naming?.trim()) void save(naming.trim());
            }}
          >
            <DialogHeader>
              <DialogTitle>Salvar como projeto</DialogTitle>
            </DialogHeader>
            <div className="grid gap-1.5">
              <Label htmlFor="calc-project-name">Nome do projeto</Label>
              <Input
                id="calc-project-name"
                value={naming ?? ''}
                onChange={(e) => setNaming(e.target.value)}
                autoFocus
                maxLength={160}
              />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={saving || !naming?.trim()}>
                {saving && <Loader2 className="animate-spin" />} Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
