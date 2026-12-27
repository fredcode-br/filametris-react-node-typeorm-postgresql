import { zodResolver } from '@hookform/resolvers/zod';
import { stockAdjustSchema } from '@filametris/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { toast } from 'sonner';
import type { z } from 'zod';
import { Field, handleFormError } from '@/components/form';
import { Pagination } from '@/components/list-controls';
import { EmptyState, ErrorState, LoadingRows, Stat, StatusBadge } from '@/components/page';
import { StockValue } from '@/components/stock-value';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, NativeSelect } from '@/components/ui/input';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/misc';
import { http } from '@/lib/api';
import { formatDateTime, formatNumber } from '@/lib/format';
import { ML_LISTING_STATUS, STOCK_MOVEMENT_LABELS } from '@/lib/labels';
import type { MlListing, Paginated, Product, StockMovement } from '@/lib/types';

export function StockTab({ product }: { product: Product }) {
  const [adjusting, setAdjusting] = useState(false);
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['products', 'stock-movements', product.id, page],
    queryFn: () =>
      http.get<Paginated<StockMovement>>(`/products/${product.id}/stock-movements`, { page }),
  });
  const listings = useQuery({
    queryKey: ['ml-listings', product.id],
    queryFn: async () =>
      (
        await http.get<{ data: MlListing[] }>('/integrations/mercado-livre/listings', {
          productId: product.id,
        })
      ).data,
  });
  return (
    <div className="grid gap-3">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-5">
          <dl className="flex gap-8 text-sm">
            <Stat label="Quantidade atual" value={<StockValue product={product} />} />
            <Stat label="Quantidade mínima" value={product.minStock || 'Sem aviso'} />
          </dl>
          <Button size="sm" onClick={() => setAdjusting(true)}>
            <ArrowLeftRight /> Movimentar estoque
          </Button>
        </CardContent>
        <CardContent className="border-t pt-4 text-sm">
          <p className="mb-2 font-medium">Anúncios no Mercado Livre</p>
          {listings.data?.length ? (
            <ul className="grid gap-2">
              {listings.data.map((l) => (
                <li key={l.id}>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={l.permalink ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-w-0 items-center gap-1 text-primary hover:underline"
                    >
                      <ExternalLink className="size-3.5 shrink-0" />
                      <span className="line-clamp-1">
                        {l.title}
                        {l.variationName && ` (${l.variationName})`}
                      </span>
                    </a>
                    <StatusBadge map={ML_LISTING_STATUS} value={l.status} />
                    <span className="text-xs text-muted-foreground">
                      {l.pushPending
                        ? 'Atualizando…'
                        : `${formatNumber(l.mlQuantity, 0)} no anúncio`}
                    </span>
                  </div>
                  {l.lastError && <p className="text-xs text-destructive">{l.lastError}</p>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">
              Nenhum anúncio vinculado.{' '}
              <Link to="/configuracoes?aba=integracoes" className="text-primary hover:underline">
                Vincular em Integrações
              </Link>
            </p>
          )}
        </CardContent>
      </Card>
      {error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <LoadingRows />
      ) : !data?.data.length ? (
        <EmptyState
          title="Nenhuma movimentação"
          description="Entradas, saídas, impressões e vendas do Mercado Livre aparecem aqui."
        />
      ) : (
        <Card>
          <Table stack>
            <THead>
              <TR>
                <TH>Movimentação</TH>
                <TH>Data</TH>
                <TH className="text-right">Quantidade</TH>
                <TH className="text-right">Saldo</TH>
              </TR>
            </THead>
            <TBody>
              {data.data.map((m) => (
                <TR key={m.id}>
                  <TD>
                    <p className="font-medium">{STOCK_MOVEMENT_LABELS[m.type]}</p>
                    {(m.notes || m.mlOrderId) && (
                      <p className="text-xs text-muted-foreground">
                        {m.mlOrderId ? `Pedido ${m.mlOrderId}` : m.notes}
                      </p>
                    )}
                  </TD>
                  <TD label="Data" className="tabular text-sm">
                    {formatDateTime(m.createdAt)}
                  </TD>
                  <TD label="Quantidade" className="tabular text-right">
                    {m.quantity > 0 ? '+' : ''}
                    {formatNumber(m.quantity, 0)}
                  </TD>
                  <TD label="Saldo" className="tabular text-right">
                    {formatNumber(m.balanceAfter, 0)}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
          <div className="px-4 pb-3">
            <Pagination meta={data.meta} onPage={setPage} />
          </div>
        </Card>
      )}
      <Dialog open={adjusting} onOpenChange={setAdjusting}>
        <DialogContent className="max-w-md">
          {adjusting && <AdjustForm product={product} onDone={() => setAdjusting(false)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

type In = z.input<typeof stockAdjustSchema>;
type Out = z.output<typeof stockAdjustSchema>;

function AdjustForm({ product, onDone }: { product: Product; onDone: () => void }) {
  const qc = useQueryClient();
  const form = useForm<In, unknown, Out>({
    resolver: zodResolver(stockAdjustSchema),
    defaultValues: { mode: 'in', quantity: '', notes: '' },
  });
  const mode = form.watch('mode');
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await http.post(`/products/${product.id}/stock-movements`, values);
      await Promise.all(
        ['products', 'ml-listings'].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      );
      toast.success('Estoque atualizado.');
      onDone();
    } catch (err) {
      handleFormError(form, err);
    }
  });
  const e = form.formState.errors;
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>Movimentar estoque</DialogTitle>
      </DialogHeader>
      <Field label="Tipo" error={e.mode?.message}>
        {(p) => (
          <NativeSelect {...p} {...form.register('mode')}>
            <option value="in">Entrada (somar)</option>
            <option value="out">Saída (descontar)</option>
            <option value="set">Contagem (definir o total)</option>
          </NativeSelect>
        )}
      </Field>
      <Field
        label={mode === 'set' ? 'Total contado' : 'Quantidade'}
        error={e.quantity?.message}
        hint={`Estoque atual: ${product.stockQuantity}`}
        required
      >
        {(p) => (
          <Input
            {...p}
            type="number"
            min={0}
            inputMode="numeric"
            {...form.register('quantity')}
            autoFocus
          />
        )}
      </Field>
      <Field label="Motivo" error={e.notes?.message}>
        {(p) => (
          <Input
            {...p}
            placeholder="Ex.: venda na feira, peça com defeito"
            {...form.register('notes')}
          />
        )}
      </Field>
      <DialogFooter>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}
