import { zodResolver } from '@hookform/resolvers/zod';
import { packagingCost } from '@filametris/calc-engine';
import { packagingSchema } from '@filametris/shared';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Copy,
  Package,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { useConfirm } from '@/components/confirm';
import { Field, FormSection, fieldError, handleFormError } from '@/components/form';
import { ArchivedToggle, Pagination, SearchInput } from '@/components/list-controls';
import { EmptyState, ErrorState, LoadingRows, PageHeader } from '@/components/page';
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
import { compatibleUnits, num, tryCalc, unitRef } from '@/lib/calc';
import { formatMoney, formatNumber, toInput } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { COST_DEPENDENTS, useAction, useList, useSupplyOptions, useUnits } from '@/lib/queries';
import type { Packaging } from '@/lib/types';

const INVALIDATE = ['packagings', ...COST_DEPENDENTS];

export default function PackagingsPage() {
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Packaging | 'new' | null>(null);
  const debounced = useDebounced(search);
  const { data, isLoading, error, refetch } = useList<Packaging>('packagings', {
    search: debounced || undefined,
    archived,
    page,
  });
  const duplicate = useAction((id: string) => http.post<Packaging>(`/packagings/${id}/duplicate`), {
    invalidate: INVALIDATE,
    success: 'Embalagem duplicada.',
    onSuccess: (p) => setEditing(p),
  });
  const archive = useAction(
    ({ id, value }: { id: string; value: boolean }) =>
      http.post(`/packagings/${id}/${value ? 'archive' : 'restore'}`),
    { invalidate: INVALIDATE, success: 'Embalagem atualizada.' },
  );
  const del = useAction((id: string) => http.delete(`/packagings/${id}`), {
    invalidate: INVALIDATE,
    success: 'Embalagem excluída.',
  });

  return (
    <>
      <PageHeader
        title="Embalagens"
        description="Modelos montados com insumos. O custo acompanha o preço dos insumos automaticamente."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus /> Nova embalagem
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
              placeholder="Buscar embalagem"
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
              icon={Package}
              title={archived ? 'Nenhuma embalagem arquivada' : 'Nenhuma embalagem cadastrada'}
              description="Monte embalagens com caixa, plástico bolha, fita e etiqueta. Cadastre os insumos antes."
              action={
                !archived && (
                  <Button onClick={() => setEditing('new')}>
                    <Plus /> Montar embalagem
                  </Button>
                )
              }
            />
          ) : (
            <Table stack>
              <THead>
                <TR>
                  <TH>Embalagem</TH>
                  <TH>Itens</TH>
                  <TH>Dimensões</TH>
                  <TH className="text-right">Custo</TH>
                  <TH />
                </TR>
              </THead>
              <TBody>
                {data.data.map((p) => {
                  const missing = p.derived.items.some((i) => i.cost === null);
                  return (
                    <TR key={p.id}>
                      <TD>
                        <button
                          className="text-left font-medium hover:underline"
                          onClick={() => setEditing(p)}
                        >
                          {p.name}
                        </button>
                        {p.description && (
                          <p className="max-w-72 truncate text-xs text-muted-foreground">
                            {p.description}
                          </p>
                        )}
                      </TD>
                      <TD label="Itens" className="max-w-72 text-sm text-muted-foreground">
                        <span className="line-clamp-2">
                          {p.derived.items
                            .map(
                              (i) => `${formatNumber(i.quantity, 3)} ${i.unitCode} ${i.supplyName}`,
                            )
                            .join(', ') || '—'}
                        </span>
                      </TD>
                      <TD label="Dimensões" className="tabular text-sm">
                        {p.lengthCm && p.widthCm && p.heightCm
                          ? `${toInput(p.lengthCm)} × ${toInput(p.widthCm)} × ${toInput(p.heightCm)} cm`
                          : '—'}
                      </TD>
                      <TD label="Custo" className="tabular text-right font-medium">
                        {formatMoney(p.derived.totalCost)}
                        {missing && (
                          <p className="inline-flex items-center gap-1 text-xs font-normal text-warning">
                            <AlertTriangle className="size-3" /> insumo sem custo
                          </p>
                        )}
                      </TD>
                      <TD className="text-right">
                        <RowActions
                          actions={[
                            { label: 'Editar', icon: Pencil, onSelect: () => setEditing(p) },
                            {
                              label: 'Duplicar',
                              icon: Copy,
                              onSelect: () => duplicate.mutate(p.id),
                            },
                            {
                              label: 'Arquivar',
                              icon: Archive,
                              hidden: !!p.archivedAt,
                              onSelect: () => archive.mutate({ id: p.id, value: true }),
                            },
                            {
                              label: 'Restaurar',
                              icon: ArchiveRestore,
                              hidden: !p.archivedAt,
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
                                      'Embalagens usadas em projetos não podem ser excluídas; arquive-as.',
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
                  );
                })}
              </TBody>
            </Table>
          )}
          <Pagination meta={data?.meta} onPage={setPage} />
        </CardContent>
      </Card>
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-3xl">
          {editing && (
            <PackagingForm
              key={editing === 'new' ? 'new' : editing.id}
              packaging={editing === 'new' ? null : editing}
              onDone={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

type In = z.input<typeof packagingSchema>;
type Out = z.output<typeof packagingSchema>;

function PackagingForm({ packaging, onDone }: { packaging: Packaging | null; onDone: () => void }) {
  const qc = useQueryClient();
  const supplies = useSupplyOptions();
  const units = useUnits();
  const form = useForm<In, unknown, Out>({
    resolver: zodResolver(packagingSchema),
    defaultValues: {
      name: packaging?.name ?? '',
      description: packaging?.description ?? '',
      lengthCm: toInput(packaging?.lengthCm),
      widthCm: toInput(packaging?.widthCm),
      heightCm: toInput(packaging?.heightCm),
      weightG: toInput(packaging?.weightG),
      notes: packaging?.notes ?? '',
      items:
        packaging?.derived.items.map((i) => ({
          supplyId: i.supplyId,
          quantity: toInput(i.quantity),
          unitId: i.unitId,
        })) ?? [],
    },
  });
  const items = useFieldArray({ control: form.control, name: 'items' });
  const watched = form.watch('items') ?? [];
  const allUnits = units.data ?? [];
  const lineCost = (i: number) =>
    tryCalc(() => {
      const it = watched[i];
      const supply = supplies.data?.find((s) => s.id === it?.supplyId);
      const unit = allUnits.find((u) => u.id === it?.unitId);
      if (!supply || !unit || !supply.derived.unitCost) return null;
      return packagingCost([
        {
          quantity: num(it?.quantity),
          unit: unitRef(unit),
          supplyUnit: unitRef(supply.unit),
          supplyUnitCost: supply.derived.unitCost,
        },
      ]).total;
    });
  const total = watched.reduce((acc, _it, i) => acc + Number(lineCost(i)?.toString() ?? 0), 0);

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (packaging) await http.put(`/packagings/${packaging.id}`, values);
      else await http.post('/packagings', values);
      await Promise.all(INVALIDATE.map((k) => qc.invalidateQueries({ queryKey: [k] })));
      toast.success(packaging ? 'Embalagem atualizada.' : 'Embalagem cadastrada.');
      onDone();
    } catch (err) {
      handleFormError(form, err);
    }
  });
  const e = form.formState.errors;
  const dec = (name: 'lengthCm' | 'widthCm' | 'heightCm' | 'weightG', label: string) => (
    <Field label={label} error={e[name]?.message}>
      {(p) => <Input {...p} inputMode="decimal" {...form.register(name)} />}
    </Field>
  );

  return (
    <form onSubmit={onSubmit} className="grid gap-6" noValidate>
      <DialogHeader>
        <DialogTitle>{packaging ? 'Editar embalagem' : 'Nova embalagem'}</DialogTitle>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="Nome" error={e.name?.message} required className="sm:col-span-4">
          {(p) => (
            <Input {...p} placeholder="Ex.: Caixa P com proteção" {...form.register('name')} />
          )}
        </Field>
        {dec('lengthCm', 'Comprimento (cm)')}
        {dec('widthCm', 'Largura (cm)')}
        {dec('heightCm', 'Altura (cm)')}
        {dec('weightG', 'Peso (g)')}
        <Field label="Descrição" error={e.description?.message} className="sm:col-span-4">
          {(p) => <Textarea {...p} rows={2} {...form.register('description')} />}
        </Field>
      </div>
      <FormSection title="Insumos da embalagem" description="Quantidade usada em uma embalagem.">
        {fieldError(form, 'items') && (
          <p className="text-sm text-destructive">{fieldError(form, 'items')}</p>
        )}
        <div className="grid gap-2">
          {items.fields.map((f, i) => {
            const supply = supplies.data?.find((s) => s.id === watched[i]?.supplyId);
            const cost = lineCost(i);
            return (
              <div
                key={f.id}
                className="grid grid-cols-[1fr_auto] items-start gap-2 rounded-lg border p-2 sm:grid-cols-[1fr_8rem_6rem_7rem_auto]"
              >
                <NativeSelect
                  aria-label="Insumo"
                  aria-invalid={!!fieldError(form, `items.${i}.supplyId`)}
                  className="col-span-2 sm:col-span-1"
                  {...form.register(`items.${i}.supplyId`, {
                    onChange: (ev) => {
                      const s = supplies.data?.find((x) => x.id === ev.target.value);
                      if (s) form.setValue(`items.${i}.unitId`, s.unitId);
                    },
                  })}
                >
                  <option value="">Selecione o insumo…</option>
                  {supplies.data?.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </NativeSelect>
                <Input
                  aria-label="Quantidade"
                  placeholder="Qtd."
                  inputMode="decimal"
                  aria-invalid={!!fieldError(form, `items.${i}.quantity`)}
                  {...form.register(`items.${i}.quantity`)}
                />
                <NativeSelect aria-label="Unidade" {...form.register(`items.${i}.unitId`)}>
                  {compatibleUnits(allUnits, supply?.unit).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.code}
                    </option>
                  ))}
                </NativeSelect>
                <p className="tabular self-center text-right text-sm">
                  {cost ? (
                    formatMoney(cost.toString())
                  ) : supply && !supply.derived.unitCost ? (
                    <span className="text-xs text-warning">sem custo</span>
                  ) : (
                    '—'
                  )}
                </p>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => items.remove(i)}
                  aria-label="Remover insumo"
                  className="self-center"
                >
                  <X />
                </Button>
              </div>
            );
          })}
          <div className="flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => items.append({ supplyId: '', quantity: '1', unitId: '' })}
            >
              <Plus /> Adicionar insumo
            </Button>
            <p className="text-sm">
              Custo estimado: <span className="tabular font-semibold">{formatMoney(total)}</span>
            </p>
          </div>
        </div>
      </FormSection>
      <DialogFooter>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}
