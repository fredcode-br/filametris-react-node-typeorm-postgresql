import { zodResolver } from '@hookform/resolvers/zod';
import { supplyPurchaseSchema } from '@filametris/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Ban, Pencil, ShoppingCart } from 'lucide-react';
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
import { Input, NativeSelect, Textarea } from '@/components/ui/input';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/misc';
import { http } from '@/lib/api';
import { compatibleUnits } from '@/lib/calc';
import { formatDate, formatMoney, formatNumber, formatUnitCost, todayIso } from '@/lib/format';
import { COST_DEPENDENTS, useAction, useDetail, useUnits } from '@/lib/queries';
import type { Supply } from '@/lib/types';
import { SupplyForm } from './supply-form';

export default function SupplyDetailPage() {
  const { id } = useParams();
  const { data: s, isLoading, error, refetch } = useDetail<Supply>('supplies', id);
  const [editing, setEditing] = useState(false);
  const [buying, setBuying] = useState(false);
  const confirm = useConfirm();
  const cancelPurchase = useAction(
    (purchaseId: string) => http.post(`/supplies/${id}/purchases/${purchaseId}/cancel`),
    {
      invalidate: ['supplies', ...COST_DEPENDENTS],
      success: 'Compra cancelada. Custo médio recalculado.',
    },
  );
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (isLoading || !s) return <LoadingRows rows={8} />;
  const purchases = s.purchases ?? [];
  return (
    <>
      <PageHeader
        back={<BackLink to="/insumos" label="Insumos" />}
        title={
          <span className="flex items-center gap-2">
            {s.name} {s.archivedAt && <Badge variant="outline">Arquivado</Badge>}
          </span>
        }
        description={[s.category?.name, s.supplierName].filter(Boolean).join(' · ')}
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
        <Card>
          <CardHeader>
            <CardTitle>Custo usado nos cálculos</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="tabular text-3xl font-semibold">
              {s.derived.unitCost ? formatUnitCost(s.derived.unitCost) : '—'}
              <span className="text-base font-normal text-muted-foreground"> /{s.unit.code}</span>
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {s.derived.costSource === 'manual'
                ? 'Valor manual informado no cadastro.'
                : s.derived.costSource === 'average'
                  ? 'Média ponderada das compras (com frete).'
                  : 'Registre uma compra ou informe um custo manual.'}
            </p>
            <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
              <Stat
                label="Média das compras"
                value={s.derived.averageUnitCost ? formatUnitCost(s.derived.averageUnitCost) : '—'}
              />
              <Stat label="Unidade" value={`${s.unit.name} (${s.unit.code})`} />
            </dl>
            {s.description && (
              <p className="mt-4 whitespace-pre-line text-sm text-muted-foreground">
                {s.description}
              </p>
            )}
            {s.purchaseUrl && (
              <a
                href={s.purchaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 block truncate text-sm text-primary hover:underline"
              >
                Link de compra
              </a>
            )}
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Histórico de compras</CardTitle>
          </CardHeader>
          <CardContent>
            {!purchases.length ? (
              <EmptyState title="Nenhuma compra registrada" />
            ) : (
              <Table stack>
                <THead>
                  <TR>
                    <TH>Data</TH>
                    <TH className="text-right">Quantidade</TH>
                    <TH className="text-right">Valor + frete</TH>
                    <TH />
                  </TR>
                </THead>
                <TBody>
                  {purchases.map((p) => (
                    <TR key={p.id} className={p.cancelledAt ? 'opacity-50' : undefined}>
                      <TD className="tabular">
                        {formatDate(p.purchasedOn)}
                        {p.supplierName && (
                          <p className="text-xs text-muted-foreground">{p.supplierName}</p>
                        )}
                      </TD>
                      <TD label="Quantidade" className="tabular text-right">
                        {formatNumber(p.quantity, 4)} {p.unit?.code}
                      </TD>
                      <TD label="Valor + frete" className="tabular text-right">
                        {formatMoney(Number(p.totalAmount) + Number(p.shippingAmount))}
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
                  ))}
                </TBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-w-2xl">
          {editing && <SupplyForm supply={s} onDone={() => setEditing(false)} />}
        </DialogContent>
      </Dialog>
      <Dialog open={buying} onOpenChange={setBuying}>
        <DialogContent className="max-w-lg">
          {buying && <PurchaseForm supply={s} onDone={() => setBuying(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

type PIn = z.input<typeof supplyPurchaseSchema>;
type POut = z.output<typeof supplyPurchaseSchema>;

function PurchaseForm({ supply, onDone }: { supply: Supply; onDone: () => void }) {
  const qc = useQueryClient();
  const units = useUnits();
  const form = useForm<PIn, unknown, POut>({
    resolver: zodResolver(supplyPurchaseSchema),
    defaultValues: {
      purchasedOn: todayIso(),
      quantity: '',
      unitId: supply.unitId,
      totalAmount: '',
      shippingAmount: '0',
      supplierName: supply.supplierName ?? '',
      notes: '',
    },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await http.post(`/supplies/${supply.id}/purchases`, values);
      await Promise.all(
        ['supplies', ...COST_DEPENDENTS].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      );
      toast.success('Compra registrada. Custo médio atualizado.');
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
        <DialogDescription>{supply.name}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Data" error={e.purchasedOn?.message} required>
          {(p) => <Input {...p} type="date" {...form.register('purchasedOn')} />}
        </Field>
        <Field label="Quantidade" error={e.quantity?.message ?? e.unitId?.message} required>
          {(p) => (
            <div className="flex gap-2">
              <Input {...p} inputMode="decimal" {...form.register('quantity')} />
              <NativeSelect aria-label="Unidade" className="w-24" {...form.register('unitId')}>
                {compatibleUnits(units.data ?? [], supply.unit).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code}
                  </option>
                ))}
              </NativeSelect>
            </div>
          )}
        </Field>
        <Field label="Valor pago (R$)" error={e.totalAmount?.message} required>
          {(p) => <Input {...p} inputMode="decimal" {...form.register('totalAmount')} />}
        </Field>
        <Field label="Frete (R$)" error={e.shippingAmount?.message}>
          {(p) => <Input {...p} inputMode="decimal" {...form.register('shippingAmount')} />}
        </Field>
        <Field label="Fornecedor" error={e.supplierName?.message} className="sm:col-span-2">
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
