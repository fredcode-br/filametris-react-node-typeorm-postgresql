import { zodResolver } from '@hookform/resolvers/zod';
import { LABOR_KINDS, PACKAGING_SCOPES, QUANTITY_SCOPES, projectSchema } from '@filametris/shared';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Clock, Loader2, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useFieldArray, useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import type { z } from 'zod';
import { BackLink } from '@/components/back-link';
import { Field, fieldError, handleFormError } from '@/components/form';
import { ErrorState, LoadingRows, PageHeader } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, NativeSelect, Textarea } from '@/components/ui/input';
import { CostSummary, PricingTable } from '@/features/projects/evaluation';
import { useReferenceData } from '@/features/projects/reference-data';
import { ResultBar } from '@/features/projects/result-bar';
import { useLiveEvaluation } from '@/features/projects/use-live-evaluation';
import { http } from '@/lib/api';
import {
  formatMinutes,
  formatMoney,
  formatUnitCost,
  parseDecimal,
  toInput,
  toMoneyInput,
  todayIso,
} from '@/lib/format';
import { LABOR_KIND_LABELS, SCOPE_LABELS } from '@/lib/labels';
import { useDetail, useProductOptions } from '@/lib/queries';
import type { Project, ProjectSaveResult, ReferenceDataResponse } from '@/lib/types';
import { cn } from '@/lib/utils';

export type ProjectIn = z.input<typeof projectSchema>;
type ProjectOut = z.output<typeof projectSchema>;
type Form = UseFormReturn<ProjectIn, unknown, ProjectOut>;

export default function ProjectEditorPage() {
  const { id } = useParams();
  const project = useDetail<Project>('projects', id);
  const refs = useReferenceData(id);
  if (project.error)
    return <ErrorState error={project.error} onRetry={() => void project.refetch()} />;
  if (refs.error) return <ErrorState error={refs.error} onRetry={() => void refs.refetch()} />;
  if ((id && !project.data) || !refs.data) return <LoadingRows rows={10} />;
  return <ProjectEditor project={id ? project.data! : null} refs={refs.data} />;
}

export function projectToForm(p: Project): ProjectIn {
  const l = p.lines!;
  return {
    name: p.name,
    productId: p.productId ?? '',
    commercialUnits: p.commercialUnits,
    physicalPieces: p.physicalPieces,
    unitsPerOrder: p.unitsPerOrder,
    projectDate: p.projectDate,
    notes: p.notes ?? '',
    primaryProfileId: p.primaryProfileId ?? '',
    failureRatePct: toInput(p.failureRatePct),
    laborCostPerHour: toInput(p.laborCostPerHour),
    energyCostPerKwh: toInput(p.energyCostPerKwh),
    marginPct: toInput(p.marginPct),
    origin: p.origin,
    prints: l.prints.map((x) => ({
      printerId: x.printerId ?? '',
      filamentId: x.filamentId ?? '',
      gramsPerCycle: toInput(x.gramsPerCycle),
      minutesPerCycle: toInput(x.minutesPerCycle),
      cycles: toInput(x.cycles),
      pricePerGramOverride: toInput(x.pricePerGramOverride),
      powerKwhPerHourOverride: toInput(x.powerKwhPerHourOverride),
      depreciationPerHourOverride: toInput(x.depreciationPerHourOverride),
      maintenancePerHourOverride: toInput(x.maintenancePerHourOverride),
    })),
    labor: l.labor.map((x) => ({
      kind: x.kind as never,
      description: x.description ?? '',
      minutes: toInput(x.minutes),
      scope: x.scope as never,
    })),
    supplies: l.supplies.map((x) => ({
      supplyId: x.supplyId,
      quantity: toInput(x.quantity),
      unitId: x.unitId,
      scope: x.scope as never,
    })),
    packagings: l.packagings.map((x) => ({
      packagingId: x.packagingId,
      quantity: toInput(x.quantity),
      scope: x.scope as never,
    })),
    additionalCosts: l.additionalCosts.map((x) => ({
      description: x.description,
      unitAmount: toMoneyInput(x.unitAmount),
      quantity: toInput(x.quantity),
      scope: x.scope as never,
    })),
  };
}

const emptyPrint = () => ({
  printerId: '',
  filamentId: '',
  gramsPerCycle: '',
  minutesPerCycle: '',
  cycles: '1',
  pricePerGramOverride: '',
  powerKwhPerHourOverride: '',
  depreciationPerHourOverride: '',
  maintenancePerHourOverride: '',
});

function ProjectEditor({
  project,
  refs,
}: {
  project: Project | null;
  refs: ReferenceDataResponse;
}) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const products = useProductOptions();
  const presetProduct = params.get('produto');
  const form: Form = useForm<ProjectIn, unknown, ProjectOut>({
    resolver: zodResolver(projectSchema),
    defaultValues: project
      ? projectToForm(project)
      : {
          name: '',
          productId: presetProduct ?? '',
          commercialUnits: 1,
          physicalPieces: 1,
          unitsPerOrder: 1,
          projectDate: todayIso(),
          notes: '',
          primaryProfileId: refs.defaults.directProfileId ?? '',
          failureRatePct: '',
          laborCostPerHour: '',
          energyCostPerKwh: '',
          marginPct: '',
          origin: 'manual',
          prints: [emptyPrint()],
          labor: [],
          supplies: [],
          packagings: [],
          additionalCosts: [],
        },
  });
  const values = useWatch({ control: form.control });
  const live = useLiveEvaluation(values, refs);
  const [showOverrides, setShowOverrides] = useState(
    !!(
      project &&
      (project.failureRatePct ||
        project.laborCostPerHour ||
        project.energyCostPerKwh ||
        project.marginPct)
    ),
  );

  const syncPieces = (units: unknown, productId: unknown) => {
    const product = products.data?.find((p) => p.id === productId);
    const n = Number(units);
    if (product && n > 0) form.setValue('physicalPieces', n * product.piecesPerUnit);
  };

  const onSubmit = form.handleSubmit(async (data) => {
    try {
      const res = project
        ? await http.put<ProjectSaveResult>(`/projects/${project.id}`, data)
        : await http.post<ProjectSaveResult>('/projects', data);
      const saved = res.project;
      await Promise.all(
        ['projects', 'products', 'dashboard'].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      );
      if (res.calculationError)
        toast.warning(`Salvo como rascunho: ${res.calculationError.message}`);
      else toast.success('Projeto salvo e calculado.');
      navigate(`/projetos/${saved.id}`);
    } catch (err) {
      handleFormError(form, err);
    }
  });
  const e = form.formState.errors;
  const profiles = refs.profiles.filter((p) => p.isActive || p.id === values.primaryProfileId);

  return (
    <>
      <PageHeader
        back={
          <BackLink
            to={project ? `/projetos/${project.id}` : '/projetos'}
            label={project ? project.name : 'Projetos'}
          />
        }
        title={project ? 'Editar projeto' : 'Novo projeto'}
        description="O cálculo é atualizado enquanto você preenche."
      />
      <form
        onSubmit={onSubmit}
        noValidate
        className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_26rem]"
      >
        <div className="grid min-w-0 content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Dados do projeto</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Field
                label="Nome do projeto"
                error={e.name?.message}
                required
                className="sm:col-span-2"
              >
                {(p) => (
                  <Input {...p} placeholder="Ex.: Lote de 20 vasos" {...form.register('name')} />
                )}
              </Field>
              <Field label="Produto" error={e.productId?.message}>
                {(p) => (
                  <NativeSelect
                    {...p}
                    {...form.register('productId', {
                      onChange: (ev) =>
                        syncPieces(form.getValues('commercialUnits'), ev.target.value),
                    })}
                  >
                    <option value="">Sem produto</option>
                    {products.data?.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.name}
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </Field>
              <Field label="Data" error={e.projectDate?.message} required>
                {(p) => <Input {...p} type="date" {...form.register('projectDate')} />}
              </Field>
              <Field
                label="Unidades vendáveis"
                error={e.commercialUnits?.message}
                required
                hint="Quantas unidades o lote produz."
              >
                {(p) => (
                  <Input
                    {...p}
                    type="number"
                    min={1}
                    {...form.register('commercialUnits', {
                      onChange: (ev) => syncPieces(ev.target.value, form.getValues('productId')),
                    })}
                  />
                )}
              </Field>
              <Field
                label="Peças impressas"
                error={e.physicalPieces?.message}
                required
                hint="Total de peças físicas do lote."
              >
                {(p) => <Input {...p} type="number" min={1} {...form.register('physicalPieces')} />}
              </Field>
              <Field
                label="Unidades por pedido"
                error={e.unitsPerOrder?.message}
                hint="Divide taxas e frete por pedido."
              >
                {(p) => <Input {...p} type="number" min={1} {...form.register('unitsPerOrder')} />}
              </Field>
              <Field label="Canal principal" error={e.primaryProfileId?.message}>
                {(p) => (
                  <NativeSelect {...p} {...form.register('primaryProfileId')}>
                    <option value="">Padrão</option>
                    {profiles.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.name}
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </Field>
              <div className="sm:col-span-2 xl:col-span-4">
                <button
                  type="button"
                  className="flex items-center gap-1 text-sm font-medium text-primary"
                  onClick={() => setShowOverrides((s) => !s)}
                  aria-expanded={showOverrides}
                >
                  <ChevronDown
                    className={cn('size-4 transition-transform', showOverrides && 'rotate-180')}
                  />
                  Ajustes só deste projeto
                </button>
                {showOverrides && (
                  <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <Field
                      label="Taxa de falha (%)"
                      error={e.failureRatePct?.message}
                      hint={`Padrão: ${toInput(refs.settings.failureRatePct)}%`}
                    >
                      {(p) => (
                        <Input {...p} inputMode="decimal" {...form.register('failureRatePct')} />
                      )}
                    </Field>
                    <Field
                      label="Mão de obra (R$/h)"
                      error={e.laborCostPerHour?.message}
                      hint={`Padrão: ${formatMoney(refs.settings.laborCostPerHour)}`}
                    >
                      {(p) => (
                        <Input {...p} inputMode="decimal" {...form.register('laborCostPerHour')} />
                      )}
                    </Field>
                    <Field
                      label="Energia (R$/kWh)"
                      error={e.energyCostPerKwh?.message}
                      hint={`Padrão: ${formatUnitCost(refs.settings.energyCostPerKwh)}`}
                    >
                      {(p) => (
                        <Input {...p} inputMode="decimal" {...form.register('energyCostPerKwh')} />
                      )}
                    </Field>
                    <Field
                      label="Margem (%)"
                      error={e.marginPct?.message}
                      hint={`Padrão: ${toInput(refs.settings.baseMarginPct)}%`}
                    >
                      {(p) => <Input {...p} inputMode="decimal" {...form.register('marginPct')} />}
                    </Field>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
          <PrintsSection form={form} refs={refs} />
          <LaborSection form={form} />
          <SuppliesSection form={form} refs={refs} />
          <AdditionalSection form={form} />
          <Card>
            <CardContent className="pt-5">
              <Field label="Observações" error={e.notes?.message}>
                {(p) => <Textarea {...p} rows={3} {...form.register('notes')} />}
              </Field>
            </CardContent>
          </Card>
        </div>
        <ResultBar
          targetId="resultado"
          evaluation={live.state === 'ok' ? live.evaluation : null}
          primaryProfileId={
            (values.primaryProfileId as string | undefined) || refs.defaults.directProfileId
          }
        />
        <aside id="resultado" className="scroll-mt-16 lg:sticky lg:top-20 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle>Resultado</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-5">
              {live.state === 'loading' ? (
                <Loader2 className="size-5 animate-spin text-muted-foreground" />
              ) : live.state === 'incomplete' ? (
                <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
                  {live.message}
                </p>
              ) : (
                <>
                  <CostSummary evaluation={live.evaluation} compact />
                  <PricingTable
                    evaluation={live.evaluation}
                    primaryProfileId={
                      (values.primaryProfileId as string | undefined) ||
                      refs.defaults.directProfileId
                    }
                  />
                </>
              )}
              <div className="flex gap-2">
                <Button type="submit" className="flex-1" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
                  Salvar projeto
                </Button>
                <Button variant="outline" onClick={() => navigate(-1)}>
                  Cancelar
                </Button>
              </div>
            </CardContent>
          </Card>
        </aside>
      </form>
    </>
  );
}

function Section({
  title,
  description,
  children,
  onAdd,
  addLabel,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  onAdd: () => void;
  addLabel: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2">
        {children}
        <div>
          <Button variant="outline" size="sm" onClick={onAdd}>
            <Plus /> {addLabel}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function Line({
  children,
  onRemove,
  className,
}: {
  children: React.ReactNode;
  onRemove: () => void;
  className?: string;
}) {
  return (
    <div className="relative rounded-lg border p-3 max-sm:[&>div>label:first-child]:pr-10 sm:pr-10 sm:pointer-coarse:pr-12">
      <div className={cn('grid grid-cols-2 gap-2', className)}>{children}</div>
      <Button
        variant="ghost"
        size="icon-sm"
        className="absolute top-2 right-1.5 pointer-coarse:right-1"
        onClick={onRemove}
        aria-label="Remover linha"
      >
        <X />
      </Button>
    </div>
  );
}

function Mini({
  label,
  error,
  wide,
  children,
}: {
  label: string;
  error?: string;
  /** Takes the whole line on phones, where the other fields go two by two. */
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        'grid content-start gap-1 text-xs font-medium text-muted-foreground',
        wide && 'max-sm:col-span-2',
      )}
    >
      {label}
      {children}
      {error && <span className="font-normal text-destructive">{error}</span>}
    </label>
  );
}

function optionsFor<T extends { name: string }>(
  items: Record<string, T>,
  meta: Record<string, { archived: boolean }> | undefined,
  selected: unknown[],
) {
  return Object.entries(items)
    .filter(([id]) => !meta?.[id]?.archived || selected.includes(id))
    .sort(([, a], [, b]) => a.name.localeCompare(b.name, 'pt-BR'));
}

function PrintsSection({ form, refs }: { form: Form; refs: ReferenceDataResponse }) {
  const arr = useFieldArray({ control: form.control, name: 'prints' });
  const prints = useWatch({ control: form.control, name: 'prints' }) ?? [];
  const [manual, setManual] = useState<Record<string, boolean>>({});
  const reg = form.register;
  return (
    <Section
      title="1. Impressão"
      description="Cada linha é uma impressão repetida em ciclos (mesas). Gramas e tempo por ciclo, como o fatiador informa."
      onAdd={() => arr.append(emptyPrint())}
      addLabel="Adicionar impressão"
    >
      {arr.fields.map((f, i) => {
        const line = prints[i];
        const isManual =
          manual[f.id] ?? !!(line?.pricePerGramOverride || line?.powerKwhPerHourOverride);
        const minutes = parseDecimal(String(line?.minutesPerCycle ?? ''));
        return (
          <Line
            key={f.id}
            onRemove={() => arr.remove(i)}
            className="sm:grid-cols-2 2xl:grid-cols-[1.4fr_1.4fr_1fr_1fr_0.7fr]"
          >
            <Mini wide label="Impressora" error={fieldError(form, `prints.${i}.printerId`)}>
              <NativeSelect {...reg(`prints.${i}.printerId`)}>
                <option value="">{isManual ? 'Valores manuais' : 'Selecione…'}</option>
                {optionsFor(
                  refs.printers,
                  refs.meta.printers,
                  prints.map((p) => p?.printerId),
                ).map(([id, p]) => (
                  <option key={id} value={id}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </Mini>
            <Mini wide label="Filamento" error={fieldError(form, `prints.${i}.filamentId`)}>
              <NativeSelect {...reg(`prints.${i}.filamentId`)}>
                <option value="">{isManual ? 'Preço manual' : 'Selecione…'}</option>
                {optionsFor(
                  refs.filaments,
                  refs.meta.filaments,
                  prints.map((p) => p?.filamentId),
                ).map(([id, fl]) => (
                  <option key={id} value={id}>
                    {fl.name} · {formatUnitCost(fl.pricePerGram)}/g
                  </option>
                ))}
              </NativeSelect>
            </Mini>
            <Mini label="Gramas por ciclo" error={fieldError(form, `prints.${i}.gramsPerCycle`)}>
              <Input inputMode="decimal" {...reg(`prints.${i}.gramsPerCycle`)} />
            </Mini>
            <Mini label="Minutos por ciclo" error={fieldError(form, `prints.${i}.minutesPerCycle`)}>
              <Input inputMode="decimal" {...reg(`prints.${i}.minutesPerCycle`)} />
              {minutes && Number(minutes) >= 60 && (
                <span className="font-normal">
                  <Clock className="mr-0.5 inline size-3" />
                  {formatMinutes(minutes)}
                </span>
              )}
            </Mini>
            <Mini label="Ciclos" error={fieldError(form, `prints.${i}.cycles`)}>
              <Input inputMode="numeric" {...reg(`prints.${i}.cycles`)} />
            </Mini>
            <div className="col-span-2 2xl:col-span-5">
              <button
                type="button"
                className="text-left text-xs text-primary hover:underline"
                onClick={() => setManual((m) => ({ ...m, [f.id]: !isManual }))}
              >
                {isManual
                  ? 'Ocultar valores manuais'
                  : 'Informar valores manuais (sobrescrevem os cadastros)'}
              </button>
              {isManual && (
                <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                  <Mini
                    label="Preço por grama (R$)"
                    error={fieldError(form, `prints.${i}.pricePerGramOverride`)}
                  >
                    <Input inputMode="decimal" {...reg(`prints.${i}.pricePerGramOverride`)} />
                  </Mini>
                  <Mini
                    label="Consumo (kWh/h)"
                    error={fieldError(form, `prints.${i}.powerKwhPerHourOverride`)}
                  >
                    <Input inputMode="decimal" {...reg(`prints.${i}.powerKwhPerHourOverride`)} />
                  </Mini>
                  <Mini
                    label="Depreciação (R$/h)"
                    error={fieldError(form, `prints.${i}.depreciationPerHourOverride`)}
                  >
                    <Input
                      inputMode="decimal"
                      {...reg(`prints.${i}.depreciationPerHourOverride`)}
                    />
                  </Mini>
                  <Mini
                    label="Manutenção (R$/h)"
                    error={fieldError(form, `prints.${i}.maintenancePerHourOverride`)}
                  >
                    <Input inputMode="decimal" {...reg(`prints.${i}.maintenancePerHourOverride`)} />
                  </Mini>
                </div>
              )}
            </div>
          </Line>
        );
      })}
      {fieldError(form, 'prints') && (
        <p className="text-sm text-destructive">{fieldError(form, 'prints')}</p>
      )}
    </Section>
  );
}

function ScopeSelect({
  form,
  name,
  scopes = QUANTITY_SCOPES,
}: {
  form: Form;
  name: string;
  scopes?: readonly string[];
}) {
  return (
    <NativeSelect className="max-sm:px-2" {...form.register(name as never)}>
      {scopes.map((s) => (
        <option key={s} value={s}>
          {SCOPE_LABELS[s]}
        </option>
      ))}
    </NativeSelect>
  );
}

function LaborSection({ form }: { form: Form }) {
  const arr = useFieldArray({ control: form.control, name: 'labor' });
  return (
    <Section
      title="2. Mão de obra"
      description="Tempo de trabalho manual. Escolha se o tempo vale para o lote inteiro, por unidade ou por peça."
      onAdd={() => arr.append({ kind: 'finishing', description: '', minutes: '', scope: 'unit' })}
      addLabel="Adicionar etapa"
    >
      {arr.fields.map((f, i) => (
        <Line key={f.id} onRemove={() => arr.remove(i)} className="sm:grid-cols-2 xl:grid-cols-4">
          <Mini wide label="Etapa">
            <NativeSelect {...form.register(`labor.${i}.kind`)}>
              {LABOR_KINDS.map((k) => (
                <option key={k} value={k}>
                  {LABOR_KIND_LABELS[k]}
                </option>
              ))}
            </NativeSelect>
          </Mini>
          <Mini wide label="Descrição">
            <Input {...form.register(`labor.${i}.description`)} />
          </Mini>
          <Mini label="Minutos" error={fieldError(form, `labor.${i}.minutes`)}>
            <Input inputMode="decimal" {...form.register(`labor.${i}.minutes`)} />
          </Mini>
          <Mini label="Vale para">
            <ScopeSelect form={form} name={`labor.${i}.scope`} />
          </Mini>
        </Line>
      ))}
    </Section>
  );
}

function SuppliesSection({ form, refs }: { form: Form; refs: ReferenceDataResponse }) {
  const sup = useFieldArray({ control: form.control, name: 'supplies' });
  const pack = useFieldArray({ control: form.control, name: 'packagings' });
  const supplies = useWatch({ control: form.control, name: 'supplies' }) ?? [];
  const packagings = useWatch({ control: form.control, name: 'packagings' }) ?? [];
  const units = Object.entries(refs.units);
  const unitsFor = (supplyId: string | undefined) => {
    const base = supplyId ? refs.units[refs.supplies[supplyId]?.unitId ?? ''] : undefined;
    if (!base) return units;
    return base.dimension === 'custom'
      ? units.filter(([, u]) => u.key === base.key)
      : units.filter(([, u]) => u.dimension === base.dimension);
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>3. Insumos e embalagens</CardTitle>
        <CardDescription>Itens consumidos na produção e a embalagem de envio.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2">
        {sup.fields.map((f, i) => (
          <Line
            key={f.id}
            onRemove={() => sup.remove(i)}
            className="sm:grid-cols-2 xl:grid-cols-[2fr_1fr_6rem_1fr]"
          >
            <Mini wide label="Insumo" error={fieldError(form, `supplies.${i}.supplyId`)}>
              <NativeSelect
                {...form.register(`supplies.${i}.supplyId`, {
                  onChange: (ev) => {
                    const unitId = refs.supplies[ev.target.value]?.unitId;
                    if (unitId) form.setValue(`supplies.${i}.unitId`, unitId);
                  },
                })}
              >
                <option value="">Selecione…</option>
                {optionsFor(
                  refs.supplies,
                  refs.meta.supplies,
                  supplies.map((s) => s?.supplyId),
                ).map(([id, s]) => (
                  <option key={id} value={id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
            </Mini>
            <Mini label="Quantidade" error={fieldError(form, `supplies.${i}.quantity`)}>
              <Input inputMode="decimal" {...form.register(`supplies.${i}.quantity`)} />
            </Mini>
            <Mini label="Unidade" error={fieldError(form, `supplies.${i}.unitId`)}>
              <NativeSelect {...form.register(`supplies.${i}.unitId`)}>
                {unitsFor(supplies[i]?.supplyId).map(([id, u]) => (
                  <option key={id} value={id}>
                    {u.code}
                  </option>
                ))}
              </NativeSelect>
            </Mini>
            <Mini wide label="Vale para">
              <ScopeSelect form={form} name={`supplies.${i}.scope`} />
            </Mini>
          </Line>
        ))}
        {pack.fields.map((f, i) => (
          <Line key={f.id} onRemove={() => pack.remove(i)} className="sm:grid-cols-[2fr_1fr_1fr]">
            <Mini wide label="Embalagem" error={fieldError(form, `packagings.${i}.packagingId`)}>
              <NativeSelect {...form.register(`packagings.${i}.packagingId`)}>
                <option value="">Selecione…</option>
                {optionsFor(
                  refs.packagings,
                  refs.meta.packagings,
                  packagings.map((p) => p?.packagingId),
                ).map(([id, p]) => (
                  <option key={id} value={id}>
                    {p.name} · {formatMoney(p.unitCost)}
                  </option>
                ))}
              </NativeSelect>
            </Mini>
            <Mini label="Quantidade" error={fieldError(form, `packagings.${i}.quantity`)}>
              <Input inputMode="decimal" {...form.register(`packagings.${i}.quantity`)} />
            </Mini>
            <Mini label="Vale para">
              <ScopeSelect form={form} name={`packagings.${i}.scope`} scopes={PACKAGING_SCOPES} />
            </Mini>
          </Line>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => sup.append({ supplyId: '', quantity: '1', unitId: '', scope: 'unit' })}
          >
            <Plus /> Adicionar insumo
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => pack.append({ packagingId: '', quantity: '1', scope: 'unit' })}
          >
            <Plus /> Adicionar embalagem
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function AdditionalSection({ form }: { form: Form }) {
  const arr = useFieldArray({ control: form.control, name: 'additionalCosts' });
  return (
    <Section
      title="4. Custos adicionais"
      description="Qualquer outro custo do lote: pintura terceirizada, brinde, cartão de agradecimento."
      onAdd={() => arr.append({ description: '', unitAmount: '', quantity: '1', scope: 'batch' })}
      addLabel="Adicionar custo"
    >
      {arr.fields.map((f, i) => (
        <Line
          key={f.id}
          onRemove={() => arr.remove(i)}
          className="sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr]"
        >
          <Mini wide label="Descrição" error={fieldError(form, `additionalCosts.${i}.description`)}>
            <Input {...form.register(`additionalCosts.${i}.description`)} />
          </Mini>
          <Mini label="Valor (R$)" error={fieldError(form, `additionalCosts.${i}.unitAmount`)}>
            <Input inputMode="decimal" {...form.register(`additionalCosts.${i}.unitAmount`)} />
          </Mini>
          <Mini label="Quantidade" error={fieldError(form, `additionalCosts.${i}.quantity`)}>
            <Input inputMode="decimal" {...form.register(`additionalCosts.${i}.quantity`)} />
          </Mini>
          <Mini wide label="Vale para">
            <ScopeSelect form={form} name={`additionalCosts.${i}.scope`} />
          </Mini>
        </Line>
      ))}
    </Section>
  );
}
