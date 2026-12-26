import { zodResolver } from '@hookform/resolvers/zod';
import { printerHourlyCosts, wattsToKwhPerHour } from '@filametris/calc-engine';
import { PRINTER_STATUSES, PRINTER_TECHNOLOGIES, printerSchema } from '@filametris/shared';
import { useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  ArchiveRestore,
  Copy,
  Pencil,
  Plus,
  Printer as PrinterIcon,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { useConfirm } from '@/components/confirm';
import { Field, FormSection, handleFormError } from '@/components/form';
import { ArchivedToggle, Pagination, SearchInput } from '@/components/list-controls';
import {
  EmptyState,
  ErrorState,
  LoadingRows,
  PageHeader,
  Stat,
  StatusBadge,
} from '@/components/page';
import { RowActions } from '@/components/row-actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, NativeSelect, Textarea } from '@/components/ui/input';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/misc';
import { http } from '@/lib/api';
import { num, optNum, tryCalc } from '@/lib/calc';
import { formatMoney, formatNumber, formatUnitCost, toInput, toMoneyInput } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { PRINTER_STATUS, PRINTER_TECH_LABELS } from '@/lib/labels';
import { COST_DEPENDENTS, useAction, useList, useSettings } from '@/lib/queries';
import type { Printer } from '@/lib/types';

const INVALIDATE = ['printers', ...COST_DEPENDENTS];

export default function PrintersPage() {
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Printer | 'new' | null>(null);
  const debounced = useDebounced(search);
  const { data, isLoading, error, refetch } = useList<Printer>('printers', {
    search: debounced || undefined,
    archived,
    page,
  });
  const duplicate = useAction((id: string) => http.post<Printer>(`/printers/${id}/duplicate`), {
    invalidate: INVALIDATE,
    success: 'Impressora duplicada.',
    onSuccess: (p) => setEditing(p),
  });
  const archive = useAction(
    ({ id, value }: { id: string; value: boolean }) =>
      http.post(`/printers/${id}/${value ? 'archive' : 'restore'}`),
    { invalidate: INVALIDATE, success: 'Impressora atualizada.' },
  );
  const del = useAction((id: string) => http.delete(`/printers/${id}`), {
    invalidate: INVALIDATE,
    success: 'Impressora excluída.',
  });

  return (
    <>
      <PageHeader
        title="Impressoras"
        description="Depreciação, manutenção e energia por hora de impressão."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus /> Nova impressora
          </Button>
        }
      />
      <Card>
        <CardContent className="grid gap-3 pt-5">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Buscar nome ou modelo"
            />
            <div className="sm:ml-auto">
              <ArchivedToggle
                checked={archived}
                onChange={(v) => {
                  setArchived(v);
                  setPage(1);
                }}
                label="Ver arquivadas"
              />
            </div>
          </div>
          {error ? (
            <ErrorState error={error} onRetry={() => void refetch()} />
          ) : isLoading ? (
            <LoadingRows />
          ) : !data?.data.length ? (
            <EmptyState
              icon={PrinterIcon}
              title={archived ? 'Nenhuma impressora arquivada' : 'Nenhuma impressora cadastrada'}
              description="Cadastre suas impressoras para incluir energia, depreciação e manutenção no custo."
              action={
                !archived && (
                  <Button onClick={() => setEditing('new')}>
                    <Plus /> Cadastrar impressora
                  </Button>
                )
              }
            />
          ) : (
            <Table stack>
              <THead>
                <TR>
                  <TH>Impressora</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Consumo</TH>
                  <TH className="text-right">Depreciação/h</TH>
                  <TH className="text-right">Manutenção/h</TH>
                  <TH className="text-right">Energia/h</TH>
                  <TH className="text-right">Custo/h</TH>
                  <TH />
                </TR>
              </THead>
              <TBody>
                {data.data.map((p) => (
                  <TR key={p.id}>
                    <TD>
                      <button
                        className="text-left font-medium hover:underline"
                        onClick={() => setEditing(p)}
                      >
                        {p.name}
                      </button>
                      <p className="text-xs text-muted-foreground">
                        {[p.manufacturer, p.model].filter(Boolean).join(' · ')}
                      </p>
                    </TD>
                    <TD label="Status">
                      <StatusBadge map={PRINTER_STATUS} value={p.status} />
                    </TD>
                    <TD label="Consumo" className="tabular text-right">
                      {formatNumber(p.derived.powerWatts, 0)} W
                    </TD>
                    <TD label="Depreciação/h" className="tabular text-right">
                      {formatUnitCost(p.derived.depreciationPerHour)}
                    </TD>
                    <TD label="Manutenção/h" className="tabular text-right">
                      {formatUnitCost(p.derived.maintenancePerHour)}
                    </TD>
                    <TD label="Energia/h" className="tabular text-right">
                      {formatUnitCost(p.derived.energyPerHour)}
                    </TD>
                    <TD label="Custo/h" className="tabular text-right font-medium">
                      {formatUnitCost(p.derived.operationalCostPerHour)}
                    </TD>
                    <TD className="text-right">
                      <RowActions
                        actions={[
                          { label: 'Editar', icon: Pencil, onSelect: () => setEditing(p) },
                          { label: 'Duplicar', icon: Copy, onSelect: () => duplicate.mutate(p.id) },
                          {
                            label: 'Arquivar',
                            icon: Archive,
                            hidden: p.status === 'archived',
                            onSelect: () => archive.mutate({ id: p.id, value: true }),
                          },
                          {
                            label: 'Restaurar',
                            icon: ArchiveRestore,
                            hidden: p.status !== 'archived',
                            onSelect: () => archive.mutate({ id: p.id, value: false }),
                          },
                          {
                            label: 'Excluir',
                            icon: Trash2,
                            destructive: true,
                            separatorBefore: true,
                            onSelect: async () => {
                              if (
                                await confirm({
                                  title: `Excluir "${p.name}"?`,
                                  description:
                                    'Impressoras usadas em projetos não podem ser excluídas; arquive-as.',
                                  confirmLabel: 'Excluir',
                                  destructive: true,
                                })
                              )
                                del.mutate(p.id);
                            },
                          },
                        ]}
                      />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
          <Pagination meta={data?.meta} onPage={setPage} />
        </CardContent>
      </Card>
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-3xl">
          {editing && (
            <PrinterForm
              key={editing === 'new' ? 'new' : editing.id}
              printer={editing === 'new' ? null : editing}
              onDone={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

type In = z.input<typeof printerSchema>;
type Out = z.output<typeof printerSchema>;

function PrinterForm({ printer, onDone }: { printer: Printer | null; onDone: () => void }) {
  const qc = useQueryClient();
  const settings = useSettings();
  const form = useForm<In, unknown, Out>({
    resolver: zodResolver(printerSchema),
    defaultValues: {
      name: printer?.name ?? '',
      manufacturer: printer?.manufacturer ?? '',
      model: printer?.model ?? '',
      serialNumber: printer?.serialNumber ?? '',
      technology: (printer?.technology as In['technology']) ?? 'fdm',
      acquisitionValue: toMoneyInput(printer?.acquisitionValue),
      referenceValue: toMoneyInput(printer?.referenceValue),
      residualValue: toMoneyInput(printer?.residualValue ?? '0'),
      lifespanHours: toInput(printer?.lifespanHours ?? '5000'),
      lifetimeMaintenanceCost: toMoneyInput(printer?.lifetimeMaintenanceCost ?? '0'),
      powerKwhPerHour: toInput(printer?.powerKwhPerHour),
      powerWatts: '',
      acquiredOn: printer?.acquiredOn ?? '',
      notes: printer?.notes ?? '',
      status: (printer?.status as In['status']) ?? 'active',
    },
  });
  const v = form.watch();
  const kwh = tryCalc(
    () => optNum(v.powerKwhPerHour) ?? wattsToKwhPerHour(num(v.powerWatts)).toString(),
  );
  const costs = tryCalc(() =>
    printerHourlyCosts(
      {
        acquisitionValue: num(v.acquisitionValue),
        referenceValue: optNum(v.referenceValue),
        residualValue: optNum(v.residualValue) ?? '0',
        lifespanHours: num(v.lifespanHours),
        lifetimeMaintenanceCost: optNum(v.lifetimeMaintenanceCost) ?? '0',
        powerKwhPerHour: kwh ?? num(''),
      },
      settings.data?.energyCostPerKwh ?? '0',
    ),
  );

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      // The watts field is only a converter: send kWh/h when both are present.
      const body = values.powerKwhPerHour !== null ? { ...values, powerWatts: null } : values;
      if (printer) await http.put(`/printers/${printer.id}`, body);
      else await http.post('/printers', body);
      await Promise.all(INVALIDATE.map((k) => qc.invalidateQueries({ queryKey: [k] })));
      toast.success(printer ? 'Impressora atualizada.' : 'Impressora cadastrada.');
      onDone();
    } catch (err) {
      handleFormError(form, err);
    }
  });
  const e = form.formState.errors;
  const dec = (name: keyof In, label: string, hint?: string, required?: boolean) => (
    <Field label={label} error={e[name]?.message} hint={hint} required={required}>
      {(p) => <Input {...p} inputMode="decimal" {...form.register(name)} />}
    </Field>
  );

  return (
    <form onSubmit={onSubmit} className="grid gap-6" noValidate>
      <DialogHeader>
        <DialogTitle>{printer ? 'Editar impressora' : 'Nova impressora'}</DialogTitle>
      </DialogHeader>
      <FormSection title="Identificação">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Nome" error={e.name?.message} required className="sm:col-span-2">
            {(p) => <Input {...p} placeholder="Ex.: Bambu A1 #1" {...form.register('name')} />}
          </Field>
          <Field label="Status" error={e.status?.message}>
            {(p) => (
              <NativeSelect {...p} {...form.register('status')}>
                {PRINTER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {PRINTER_STATUS[s]?.label}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field label="Fabricante" error={e.manufacturer?.message}>
            {(p) => <Input {...p} {...form.register('manufacturer')} />}
          </Field>
          <Field label="Modelo" error={e.model?.message}>
            {(p) => <Input {...p} {...form.register('model')} />}
          </Field>
          <Field label="Tecnologia" error={e.technology?.message}>
            {(p) => (
              <NativeSelect {...p} {...form.register('technology')}>
                {PRINTER_TECHNOLOGIES.map((t) => (
                  <option key={t} value={t}>
                    {PRINTER_TECH_LABELS[t]}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field label="Número de série" error={e.serialNumber?.message}>
            {(p) => <Input {...p} {...form.register('serialNumber')} />}
          </Field>
          <Field label="Data de aquisição" error={e.acquiredOn?.message}>
            {(p) => <Input {...p} type="date" {...form.register('acquiredOn')} />}
          </Field>
        </div>
      </FormSection>
      <FormSection
        title="Custos"
        description="A depreciação divide (valor de referência − residual) pela vida útil."
      >
        <div className="grid gap-4 sm:grid-cols-3">
          {dec('acquisitionValue', 'Valor de aquisição (R$)', undefined, true)}
          {dec('referenceValue', 'Valor de reposição (R$)', 'Vazio usa o de aquisição.')}
          {dec('residualValue', 'Valor residual (R$)', 'Quanto vale ao fim da vida útil.')}
          {dec('lifespanHours', 'Vida útil (horas)', 'Ex.: 5.000 h para uso intenso.', true)}
          {dec(
            'lifetimeMaintenanceCost',
            'Manutenção na vida útil (R$)',
            'Bicos, correias, peças.',
          )}
          <div />
          {dec(
            'powerWatts',
            'Potência média (W)',
            kwh ? `= ${formatNumber(kwh, 4)} kWh/h` : 'Ex.: 150 W.',
          )}
          {dec('powerKwhPerHour', 'Ou consumo (kWh por hora)', 'Prevalece sobre a potência.')}
        </div>
        <dl className="grid grid-cols-2 gap-4 rounded-lg bg-muted/60 p-3 text-sm sm:grid-cols-4">
          <Stat
            label="Depreciação/h"
            value={formatUnitCost(costs?.depreciationPerHour.toString())}
          />
          <Stat label="Manutenção/h" value={formatUnitCost(costs?.maintenancePerHour.toString())} />
          <Stat
            label="Energia/h"
            value={formatUnitCost(costs?.energyPerHour.toString())}
            hint={`a ${formatMoney(settings.data?.energyCostPerKwh)}/kWh`}
          />
          <Stat
            label="Custo por hora"
            value={formatUnitCost(costs?.operationalCostPerHour.toString())}
          />
        </dl>
      </FormSection>
      <Field label="Observações" error={e.notes?.message}>
        {(p) => <Textarea {...p} rows={2} {...form.register('notes')} />}
      </Field>
      <DialogFooter>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}
