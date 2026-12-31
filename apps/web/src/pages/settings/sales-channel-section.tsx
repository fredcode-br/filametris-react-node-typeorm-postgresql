import { useQuery } from '@tanstack/react-query';
import { Link2, Link2Off, RefreshCw, Store } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useConfirm } from '@/components/confirm';
import { Field } from '@/components/form';
import { EmptyState, ErrorState, LoadingRows, StatusBadge } from '@/components/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { NativeSelect } from '@/components/ui/input';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/misc';
import { http } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate, formatDateTime, formatNumber } from '@/lib/format';
import { LISTING_STATUS } from '@/lib/labels';
import { useAction, useProductOptions } from '@/lib/queries';
import type { ChannelListing, ChannelStatus } from '@/lib/types';
import { type SalesChannel, SetupSteps } from './sales-channels';

const invalidates = (channel: SalesChannel) => [
  `${channel.key}-status`,
  `${channel.key}-listings`,
  'products',
];

/** Connection and listings of one sales channel (Mercado Livre, Shopee). */
export function SalesChannelSection({ channel }: { channel: SalesChannel }) {
  const [params, setParams] = useSearchParams();
  // Result of the authorization, sent back by the API in the address (?ml=, ?shopee=).
  const outcome = params.get(channel.key);
  useEffect(() => {
    if (!outcome) return;
    if (outcome === 'conectado')
      toast.success(`${channel.account.connected}.`, { id: channel.key });
    else toast.error(channel.outcomes[outcome] ?? channel.outcomes.failed, { id: channel.key });
    setParams({ aba: 'integracoes' }, { replace: true });
  }, [channel, outcome, setParams]);

  const { data, error, refetch } = useQuery({
    queryKey: [`${channel.key}-status`],
    queryFn: () => http.get<ChannelStatus>(channel.base),
  });
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (!data) return <LoadingRows rows={4} />;
  return (
    <>
      <ConnectionCard channel={channel} status={data} />
      {data.connection?.status === 'active' && <ListingsCard channel={channel} />}
    </>
  );
}

function ConnectionCard({ channel, status }: { channel: SalesChannel; status: ChannelStatus }) {
  const confirm = useConfirm();
  const { organization } = useAuth();
  const canEdit = organization?.role === 'owner' || organization?.role === 'admin';
  const connect = useAction(() => http.post<{ url: string }>(`${channel.base}/connect`), {
    onSuccess: ({ url }) => window.location.assign(url),
  });
  const sync = useAction(() => http.post(`${channel.base}/sync`), {
    invalidate: invalidates(channel),
    success: 'Sincronização concluída.',
  });
  const pause = useAction(
    (syncEnabled: boolean) => http.put(`${channel.base}/settings`, { syncEnabled }),
    {
      invalidate: invalidates(channel),
    },
  );
  const disconnect = useAction(() => http.delete(channel.base), {
    invalidate: invalidates(channel),
    success: `${channel.account.disconnected}.`,
  });
  const c = status.connection;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <Store className="size-4" /> {channel.name}
          {c?.status === 'active' && (
            <Badge variant={c.syncEnabled ? 'success' : 'warning'}>
              {c.syncEnabled ? 'Conectado' : 'Pausado'}
            </Badge>
          )}
          {c?.status === 'reauth_required' && <Badge variant="destructive">Reconectar</Badge>}
        </CardTitle>
        <CardDescription>
          O estoque do Filametris é o principal: vendas {channel.from} dão baixa aqui, e cada
          mudança de estoque atualiza os anúncios vinculados.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        {!status.configured ? (
          <SetupSteps channel={channel} status={status} />
        ) : !c ? (
          <div>
            <Button
              disabled={!canEdit || connect.isPending}
              onClick={() => connect.mutate(undefined)}
            >
              <Link2 /> {channel.account.connect}
            </Button>
          </div>
        ) : (
          <>
            <p>
              {channel.account.label} <strong>{c.nickname}</strong>
              <span className="text-muted-foreground">
                {' '}
                · última sincronização: {formatDateTime(c.lastSyncAt, 'ainda não houve')}
              </span>
            </p>
            {c.authorizationExpiresAt && (
              <p className="text-muted-foreground">
                Autorização válida até {formatDate(c.authorizationExpiresAt)}. Depois, conecte
                novamente.
              </p>
            )}
            {c.lastError && <p className="text-destructive">{c.lastError}</p>}
            <div className="flex flex-wrap gap-2">
              {c.status === 'reauth_required' ? (
                <Button
                  disabled={!canEdit || connect.isPending}
                  onClick={() => connect.mutate(undefined)}
                >
                  <Link2 /> Conectar novamente
                </Button>
              ) : (
                <>
                  <Button
                    variant="outline"
                    disabled={!c.syncEnabled || sync.isPending}
                    onClick={() => sync.mutate(undefined)}
                  >
                    <RefreshCw className={sync.isPending ? 'animate-spin' : undefined} />{' '}
                    Sincronizar agora
                  </Button>
                  {canEdit && (
                    <Button
                      variant="outline"
                      disabled={pause.isPending}
                      onClick={() => pause.mutate(!c.syncEnabled)}
                    >
                      {c.syncEnabled ? 'Pausar sincronização' : 'Retomar sincronização'}
                    </Button>
                  )}
                </>
              )}
              {canEdit && (
                <Button
                  variant="ghost"
                  onClick={async () => {
                    if (
                      await confirm({
                        title: `Desconectar ${channel.the}?`,
                        description:
                          'O estoque deixa de ser sincronizado. Os vínculos ficam guardados para quando você conectar de novo.',
                        confirmLabel: 'Desconectar',
                        destructive: true,
                      })
                    )
                      disconnect.mutate(undefined);
                  }}
                >
                  <Link2Off /> Desconectar
                </Button>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function ListingsCard({ channel }: { channel: SalesChannel }) {
  const [linking, setLinking] = useState<ChannelListing | null>(null);
  const { data, error, refetch } = useQuery({
    queryKey: [`${channel.key}-listings`, 'all'],
    queryFn: async () =>
      (await http.get<{ data: ChannelListing[] }>(`${channel.base}/listings`)).data,
  });
  const refresh = useAction(() => http.post(`${channel.base}/listings/refresh`), {
    invalidate: invalidates(channel),
    success: 'Anúncios atualizados.',
  });
  const linkAll = useAction(
    () => http.post<{ linked: number; skipped: number }>(`${channel.base}/listings/link-by-sku`),
    {
      invalidate: invalidates(channel),
      success: (r) =>
        `${r.linked} ${r.linked === 1 ? 'anúncio vinculado' : 'anúncios vinculados'}.` +
        (r.skipped ? ` ${r.skipped} com quantidades diferentes: vincule um a um.` : ''),
    },
  );
  const unlink = useAction((id: string) => http.delete(`${channel.base}/listings/${id}/product`), {
    invalidate: invalidates(channel),
    success: 'Anúncio desvinculado. O estoque dele não muda mais por aqui.',
  });
  const suggestions = data?.filter((l) => l.suggestedProduct && !l.isFull).length ?? 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Anúncios {channel.at}</CardTitle>
        <CardDescription>
          Só anúncios vinculados a um produto são sincronizados. Os demais não são alterados.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={refresh.isPending}
            onClick={() => refresh.mutate(undefined)}
          >
            <RefreshCw className={refresh.isPending ? 'animate-spin' : undefined} /> Buscar anúncios
          </Button>
          {suggestions > 0 && (
            <Button
              size="sm"
              disabled={linkAll.isPending}
              onClick={() => linkAll.mutate(undefined)}
            >
              <Link2 /> Vincular {suggestions} por SKU
            </Button>
          )}
        </div>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : !data ? (
          <LoadingRows />
        ) : !data.length ? (
          <EmptyState
            icon={Store}
            title="Nenhum anúncio carregado"
            description='Clique em "Buscar anúncios" para trazer os seus anúncios.'
          />
        ) : (
          <Table stack>
            <THead>
              <TR>
                <TH>Anúncio</TH>
                <TH>SKU</TH>
                <TH>Status</TH>
                <TH className="text-right">No anúncio</TH>
                <TH>Produto</TH>
                <TH className="text-right">Estoque</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {data.map((l) => (
                <TR key={l.id}>
                  <TD>
                    <a
                      href={l.permalink ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="line-clamp-2 font-medium break-words hover:underline"
                    >
                      {l.title}
                    </a>
                    <p className="text-xs text-muted-foreground">
                      {[l.itemId, l.variationName].filter(Boolean).join(' · ')}
                    </p>
                    {l.lastError && <p className="text-xs text-destructive">{l.lastError}</p>}
                  </TD>
                  <TD label="SKU" className="font-mono text-xs">
                    {l.sku ?? '—'}
                  </TD>
                  <TD label="Status">
                    <StatusBadge map={LISTING_STATUS} value={l.status} />
                  </TD>
                  <TD label="No anúncio" className="tabular text-right">
                    {l.pushPending && l.productId
                      ? 'Atualizando…'
                      : formatNumber(l.remoteQuantity, 0)}
                  </TD>
                  <TD label="Produto">
                    {l.product ? (
                      <Link to={`/produtos/${l.product.id}`} className="hover:underline">
                        {l.product.name}
                      </Link>
                    ) : l.isFull ? (
                      <span className="text-muted-foreground">{channel.fullLabel}</span>
                    ) : l.suggestedProduct ? (
                      <span className="text-muted-foreground">
                        Sugestão: {l.suggestedProduct.name}
                      </span>
                    ) : (
                      '—'
                    )}
                  </TD>
                  <TD label="Estoque" className="tabular text-right">
                    {formatNumber((l.product ?? l.suggestedProduct)?.stockQuantity, 0)}
                  </TD>
                  <TD className="text-right">
                    {l.productId ? (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Desvincular"
                        title="Desvincular"
                        onClick={() => unlink.mutate(l.id)}
                      >
                        <Link2Off />
                      </Button>
                    ) : (
                      !l.isFull && (
                        <Button variant="outline" size="sm" onClick={() => setLinking(l)}>
                          Vincular
                        </Button>
                      )
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </CardContent>
      <Dialog open={!!linking} onOpenChange={(o) => !o && setLinking(null)}>
        <DialogContent className="max-w-md">
          {linking && (
            <LinkForm channel={channel} listing={linking} onDone={() => setLinking(null)} />
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function LinkForm({
  channel,
  listing,
  onDone,
}: {
  channel: SalesChannel;
  listing: ChannelListing;
  onDone: () => void;
}) {
  const products = useProductOptions();
  const [productId, setProductId] = useState(listing.suggestedProduct?.id ?? '');
  const [source, setSource] = useState<'listing' | 'filametris'>('listing');
  const product =
    products.data?.find((p) => p.id === productId) ??
    (listing.suggestedProduct?.id === productId ? listing.suggestedProduct : null);
  const link = useAction(
    () =>
      http.put(`${channel.base}/listings/${listing.id}/product`, {
        productId,
        source: source === 'listing' ? channel.listingSource : source,
      }),
    { invalidate: invalidates(channel), success: 'Anúncio vinculado.', onSuccess: onDone },
  );
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        link.mutate(undefined);
      }}
    >
      <DialogHeader>
        <DialogTitle>Vincular anúncio</DialogTitle>
        <DialogDescription>
          {listing.title}
          {listing.variationName && ` (${listing.variationName})`}
        </DialogDescription>
      </DialogHeader>
      <Field label="Produto" required className="min-w-0">
        {(p) => (
          <NativeSelect {...p} value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">Selecione…</option>
            {products.data?.map((x) => (
              <option key={x.id} value={x.id}>
                {[x.sku, x.name].filter(Boolean).join(' · ')}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      {product && (
        <Field
          label="Quantidade que vale agora"
          hint={
            source === 'filametris'
              ? product.stockQuantity <= 0
                ? channel.zeroStockHint
                : 'O anúncio passa a ter a quantidade do Filametris.'
              : 'O estoque do produto passa a ter a quantidade do anúncio.'
          }
        >
          {(p) => (
            <NativeSelect
              {...p}
              value={source}
              onChange={(e) => setSource(e.target.value as typeof source)}
            >
              <option value="listing">Do anúncio: {formatNumber(listing.remoteQuantity, 0)}</option>
              <option value="filametris">
                Do Filametris: {formatNumber(product.stockQuantity, 0)}
              </option>
            </NativeSelect>
          )}
        </Field>
      )}
      <DialogFooter>
        <Button type="submit" disabled={!productId || link.isPending}>
          <Link2 /> Vincular
        </Button>
      </DialogFooter>
    </form>
  );
}
