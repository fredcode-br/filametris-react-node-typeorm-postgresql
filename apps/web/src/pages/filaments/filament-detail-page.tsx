import { zodResolver } from '@hookform/resolvers/zod';
import { filamentPurchaseSchema } from '@filametris/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Ban, Pencil, Plus, ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useParams } from 'react-router';
import { toast } from 'sonner';
import type { z } from 'zod';
import { BackLink } from '@/components/back-link';
import { useConfirm } from '@/components/confirm';
import { Field, handleFormError } from '@/components/form';
import { EmptyState, ErrorState, LoadingRows, PageHeader, Stat } from '@/components/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/misc';
import { http } from '@/lib/api';
import {
  formatDate,
  formatMoney,
  formatNumber,
  formatUnitCost,
  toInput,
  todayIso,
} from '@/lib/format';
import { PRICE_SOURCE_LABELS } from '@/lib/labels';
import { COST_DEPENDENTS, useAction, useDetail } from '@/lib/queries';
import type { Filament } from '@/lib/types';
import { FilamentForm } from './filament-form';
import { ColorDot } from './filaments-page';

export default function FilamentDetailPage() {
  const { id } = useParams();
  const { data: f, isLoading, error, refetch } = useDetail<Filament>('filaments', id);
  const [editing, setEditing] = useState(false);
  const [buying, setBuying] = useState(false);
  const confirm = useConfirm();
  const cancelPurchase = useAction(
    (purchaseId: string) => http.post(`/filaments/${id}/purchases/${purchaseId}/cancel`),
    {
      invalidate: ['filaments', ...COST_DEPENDENTS],
      success: 'Compra cancelada. Preço médio recalculado.',
    },
  );

  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (isLoading || !f) return <LoadingRows rows={8} />;
  const d = f.derived;
  const purchases = f.purchases ?? [];

  return (
    <>
      <PageHeader
        back={<BackLink to="/filamentos" label="Filamentos" />}
        title={
          <span className="flex items-center gap-2">
            <ColorDot hex={f.colorHex} className="size-5" /> {f.name}
            {f.archivedAt && <Badge variant="outline">Arquivado</Badge>}
          </span>
        }
        description={[f.material?.name, f.manufacturer, f.brand, f.colorName]
          .filter(Boolean)
          .join(' · ')}
        actions={
          <>
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil /> Editar
            </Button>
            <Button onClick={() => setBuying(true)}>
              <ShoppingCart /> Registrar compra
            </Button>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Custo usado nos cálculos</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="tabular text-3xl font-semibold">
              {formatUnitCost(d.pricePerGram)}
              <span className="text-base font-normal text-muted-foreground"> /g</span>
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {formatMoney(d.pricePerKg)} por kg, pelo {PRICE_SOURCE_LABELS[d.priceSource]}.
            </p>
            <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
              <Stat
                label="Preço do rolo"
                value={formatMoney(f.spoolPrice)}
                hint={`${formatMoney(d.spoolPricePerKg)}/kg`}
              />
              <Stat
                label="Média das compras"
                value={d.averagePricePerKg ? `${formatMoney(d.averagePricePerKg)}/kg` : '—'}
              />
              <Stat label="Peso líquido" value={`${formatNumber(f.netWeightKg, 3)} kg`} />
              <Stat label="Diâmetro" value={`${formatNumber(f.diameterMm, 2)} mm`} />
              <Stat
                label="Densidade"
                value={d.density ? `${formatNumber(d.density, 3)} g/cm³` : '—'}
              />
              <Stat
                label="Comprimento"
                value={d.lengthM ? `${formatNumber(d.lengthM, 0)} m` : '—'}
                hint={
                  d.lengthSource === 'manual'
                    ? 'informado'
                    : d.lengthSource
                      ? 'estimado'
                      : undefined
                }
              />
              <Stat
                label="Bico"
                value={
                  f.nozzleTempMin || f.nozzleTempMax
                    ? `${toInput(f.nozzleTempMin) || '?'}–${toInput(f.nozzleTempMax) || '?'} °C`
                    : '—'
                }
              />
              <Stat
                label="Mesa"
                value={
                  f.bedTempMin || f.bedTempMax
                    ? `${toInput(f.bedTempMin) || '?'}–${toInput(f.bedTempMax) || '?'} °C`
                    : '—'
                }
              />
            </dl>
            {(f.supplierName || f.purchaseUrl || f.notes) && (
              <div className="mt-5 grid gap-1 border-t pt-4 text-sm">
                {f.supplierName && <p>Fornecedor: {f.supplierName}</p>}
                {f.purchaseUrl && (
                  <a
                    href={f.purchaseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="truncate text-primary hover:underline"
                  >
                    Link de compra
                  </a>
                )}
                {f.notes && <p className="whitespace-pre-line text-muted-foreground">{f.notes}</p>}
              </div>
            )}
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Histórico de compras</CardTitle>
            <Button size="sm" variant="outline" onClick={() => setBuying(true)}>
              <Plus /> Compra
            </Button>
          </CardHeader>
          <CardContent>
            {!purchases.length ? (
              <EmptyState
                title="Nenhuma compra registrada"
                description="Registre as compras para o preço por grama acompanhar o que você realmente paga, incluindo frete."
              />
            ) : (
              <Table stack>
                <THead>
                  <TR>
                    <TH>Data</TH>
                    <TH className="text-right">Rolos</TH>
                    <TH className="text-right">Peso</TH>
                    <TH className="text-right">Valor + frete</TH>
                    <TH className="text-right">R$/kg</TH>
                    <TH />
                  </TR>
                </THead>
                <TBody>
                  {purchases.map((p) => {
                    const total = Number(p.totalAmount) + Number(p.shippingAmount);
                    return (
                      <TR key={p.id} className={p.cancelledAt ? 'opacity-50' : undefined}>
                        <TD className="tabular">
                          {formatDate(p.purchasedOn)}
                          {p.supplierName && (
                            <p className="text-xs text-muted-foreground">{p.supplierName}</p>
                          )}
                        </TD>
                        <TD label="Rolos" className="tabular text-right">
                          {p.spoolCount}
                        </TD>
                        <TD label="Peso" className="tabular text-right">
                          {formatNumber(p.totalNetWeightKg, 3)} kg
                        </TD>
                        <TD label="Valor + frete" className="tabular text-right">
                          {formatMoney(total)}
                          {Number(p.shippingAmount) > 0 && (
                            <p className="text-xs text-muted-foreground">
                              frete {formatMoney(p.shippingAmount)}
                            </p>
                          )}
                        </TD>
                        <TD label="R$/kg" className="tabular text-right">
                          {formatMoney(total / Number(p.totalNetWeightKg))}
                        </TD>
                        <TD className="text-right">
                          {p.cancelledAt ? (
                            <Badge variant="outline">Cancelada</Badge>
                          ) : (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label="Cancelar compra"
                              onClick={async () => {
                                if (
                                  await confirm({
                                    title: 'Cancelar esta compra?',
                                    description: 'Ela deixa de entrar no preço médio.',
                                    confirmLabel: 'Cancelar compra',
                                  })
                                )
                                  cancelPurchase.mutate(p.id);
                              }}
                            >
                              <Ban />
                            </Button>
                          )}
                        </TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-w-3xl">
          {editing && <FilamentForm filament={f} onDone={() => setEditing(false)} />}
        </DialogContent>
      </Dialog>
      <Dialog open={buying} onOpenChange={setBuying}>
        <DialogContent className="max-w-lg">
          {buying && <PurchaseForm filament={f} onDone={() => setBuying(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

type PIn = z.input<typeof filamentPurchaseSchema>;
type POut = z.output<typeof filamentPurchaseSchema>;

function PurchaseForm({ filament, onDone }: { filament: Filament; onDone: () => void }) {
  const qc = useQueryClient();
  const form = useForm<PIn, unknown, POut>({
    resolver: zodResolver(filamentPurchaseSchema),
    defaultValues: {
      purchasedOn: todayIso(),
      spoolCount: '1',
      totalNetWeightKg: toInput(filament.netWeightKg),
      totalAmount: '',
      shippingAmount: '0',
      supplierName: filament.supplierName ?? '',
      notes: '',
    },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await http.post(`/filaments/${filament.id}/purchases`, values);
      await Promise.all(
        ['filaments', ...COST_DEPENDENTS].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      );
      toast.success('Compra registrada. Preço médio atualizado.');
      onDone();
    } catch (err) {
      handleFormError(form, err);
    }
  });
  const e = form.formState.errors;
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>Registrar compra</DialogTitle>
        <DialogDescription>{filament.name}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Data" error={e.purchasedOn?.message} required>
          {(p) => <Input {...p} type="date" {...form.register('purchasedOn')} />}
        </Field>
        <Field label="Quantidade de rolos" error={e.spoolCount?.message} required>
          {(p) => (
            <Input
              {...p}
              inputMode="numeric"
              {...form.register('spoolCount', {
                onChange: (ev) => {
                  const n = Number(String(ev.target.value).replace(',', '.'));
                  if (n > 0)
                    form.setValue(
                      'totalNetWeightKg',
                      toInput(String(n * Number(filament.netWeightKg))),
                    );
                },
              })}
            />
          )}
        </Field>
        <Field label="Peso líquido total (kg)" error={e.totalNetWeightKg?.message} required>
          {(p) => <Input {...p} inputMode="decimal" {...form.register('totalNetWeightKg')} />}
        </Field>
        <Field
          label="Valor pago (R$)"
          error={e.totalAmount?.message}
          required
          hint="Total dos rolos, sem o frete."
        >
          {(p) => <Input {...p} inputMode="decimal" {...form.register('totalAmount')} />}
        </Field>
        <Field label="Frete (R$)" error={e.shippingAmount?.message}>
          {(p) => <Input {...p} inputMode="decimal" {...form.register('shippingAmount')} />}
        </Field>
        <Field label="Fornecedor" error={e.supplierName?.message}>
          {(p) => <Input {...p} {...form.register('supplierName')} />}
        </Field>
        <Field label="Observações" error={e.notes?.message} className="sm:col-span-2">
          {(p) => <Textarea {...p} rows={2} {...form.register('notes')} />}
        </Field>
      </div>
      <DialogFooter>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          Registrar
        </Button>
      </DialogFooter>
    </form>
  );
}
