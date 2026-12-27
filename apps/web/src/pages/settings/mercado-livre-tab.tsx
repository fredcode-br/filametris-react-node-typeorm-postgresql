import type { MlLinkSource } from '@filametris/shared';
import { useQuery } from '@tanstack/react-query';
import { Copy, ExternalLink, Link2, Link2Off, RefreshCw, Store } from 'lucide-react';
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
import { formatDateTime, formatNumber } from '@/lib/format';
import { ML_LISTING_STATUS } from '@/lib/labels';
import { useAction, useProductOptions } from '@/lib/queries';
import type { MlListing, MlStatus } from '@/lib/types';

const BASE = '/integrations/mercado-livre';
const INVALIDATE = ['ml-status', 'ml-listings', 'products'];

/** Results of the authorization, sent back by the API in the address (?ml=). */
const OUTCOMES: Record<string, string> = {
  expired: 'A autorização expirou. Tente conectar de novo.',
  denied: 'A autorização não foi concluída no Mercado Livre.',
  in_use: 'Esta conta do Mercado Livre já está conectada a outra empresa.',
  failed: 'O Mercado Livre recusou a conexão. Confira os dados do aplicativo e tente de novo.',
};

export function MercadoLivreTab() {
  const [params, setParams] = useSearchParams();
  const outcome = params.get('ml');
  useEffect(() => {
    if (!outcome) return;
    if (outcome === 'conectado') toast.success('Conta do Mercado Livre conectada.', { id: 'ml' });
    else toast.error(OUTCOMES[outcome] ?? OUTCOMES.failed, { id: 'ml' });
    setParams({ aba: 'integracoes' }, { replace: true });
  }, [outcome, setParams]);

  const { data, error, refetch } = useQuery({
    queryKey: ['ml-status'],
    queryFn: () => http.get<MlStatus>(BASE),
  });
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (!data) return <LoadingRows rows={4} />;
  return (
    <div className="grid gap-6">
      <ConnectionCard status={data} />
      {data.connection?.status === 'active' && <ListingsCard />}
    </div>
  );
}

function ConnectionCard({ status }: { status: MlStatus }) {
  const confirm = useConfirm();
  const { organization } = useAuth();
  const canEdit = organization?.role === 'owner' || organization?.role === 'admin';
  const connect = useAction(() => http.post<{ url: string }>(`${BASE}/connect`), {
    onSuccess: ({ url }) => window.location.assign(url),
  });
  const sync = useAction(() => http.post(`${BASE}/sync`), {
    invalidate: INVALIDATE,
    success: 'Sincronização concluída.',
  });
  const pause = useAction((syncEnabled: boolean) => http.put(`${BASE}/settings`, { syncEnabled }), {
    invalidate: INVALIDATE,
  });
  const disconnect = useAction(() => http.delete(BASE), {
    invalidate: INVALIDATE,
    success: 'Conta desconectada.',
  });
  const c = status.connection;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <Store className="size-4" /> Mercado Livre
          {c?.status === 'active' && (
            <Badge variant={c.syncEnabled ? 'success' : 'warning'}>
              {c.syncEnabled ? 'Conectado' : 'Pausado'}
            </Badge>
          )}
          {c?.status === 'reauth_required' && <Badge variant="destructive">Reconectar</Badge>}
        </CardTitle>
        <CardDescription>
          O estoque do Filametris é o principal: vendas do Mercado Livre dão baixa aqui, e cada
          mudança de estoque atualiza os anúncios vinculados.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        {!status.configured ? (
          <SetupSteps status={status} />
        ) : !c ? (
          <div>
            <Button
              disabled={!canEdit || connect.isPending}
              onClick={() => connect.mutate(undefined)}
            >
              <Link2 /> Conectar conta
            </Button>
          </div>
        ) : (
          <>
            <p>
              Conta <strong>{c.nickname}</strong>
              <span className="text-muted-foreground">
                {' '}
                · última sincronização: {formatDateTime(c.lastSyncAt, 'ainda não houve')}
              </span>
            </p>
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
                        title: 'Desconectar o Mercado Livre?',
                        description:
                          'O estoque deixa de ser sincronizado. Os vínculos ficam guardados para quando você conectar a mesma conta.',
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

function CopyValue({ value }: { value: string }) {
  return (
    <button
      type="button"
      title="Copiar"
      className="mt-1 flex w-full items-start gap-1.5 rounded-md bg-muted px-2 py-1.5 text-left font-mono text-xs break-all hover:bg-muted/70"
      onClick={() => {
        void navigator.clipboard?.writeText(value);
        toast.success('Copiado.');
      }}
    >
      <Copy className="mt-0.5 size-3.5 shrink-0" /> {value}
    </button>
  );
}

function SetupSteps({ status }: { status: MlStatus }) {
  return (
    <ol className="grid list-decimal gap-3 pl-5">
      <li>
        Entre no{' '}
        <a
          href="https://developers.mercadolivre.com.br/devcenter"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-primary hover:underline"
        >
          DevCenter do Mercado Livre <ExternalLink className="size-3.5" />
        </a>{' '}
        com a conta da loja e crie um aplicativo, com permissão de leitura e escrita e acesso
        offline (refresh token).
      </li>
      <li>
        Em URI de redirect, informe:
        <CopyValue value={status.redirectUri} />
      </li>
      <li>
        Em notificações, marque o tópico <code>orders_v2</code> e informe:
        <CopyValue value={status.notificationsUrl} />
      </li>
      <li>
        Cadastre o ID e a chave secreta do aplicativo nas variáveis <code>ML_CLIENT_ID</code> e{' '}
        <code>ML_CLIENT_SECRET</code> do servidor. Depois, volte aqui para conectar a conta.
      </li>
    </ol>
  );
}

function ListingsCard() {
  const [linking, setLinking] = useState<MlListing | null>(null);
  const { data, error, refetch } = useQuery({
    queryKey: ['ml-listings', 'all'],
    queryFn: async () => (await http.get<{ data: MlListing[] }>(`${BASE}/listings`)).data,
  });
  const refresh = useAction(() => http.post(`${BASE}/listings/refresh`), {
    invalidate: INVALIDATE,
    success: 'Anúncios atualizados.',
  });
  const linkAll = useAction(
    () => http.post<{ linked: number; skipped: number }>(`${BASE}/listings/link-by-sku`),
    {
      invalidate: INVALIDATE,
      success: (r) =>
        `${r.linked} ${r.linked === 1 ? 'anúncio vinculado' : 'anúncios vinculados'}.` +
        (r.skipped ? ` ${r.skipped} com quantidades diferentes: vincule um a um.` : ''),
    },
  );
  const unlink = useAction((id: string) => http.delete(`${BASE}/listings/${id}/product`), {
    invalidate: INVALIDATE,
    success: 'Anúncio desvinculado. O estoque dele não muda mais por aqui.',
  });
  const suggestions = data?.filter((l) => l.suggestedProduct && !l.isFull).length ?? 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Anúncios</CardTitle>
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
            description='Clique em "Buscar anúncios" para trazer os anúncios da sua conta.'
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
                    <StatusBadge map={ML_LISTING_STATUS} value={l.status} />
                  </TD>
                  <TD label="No anúncio" className="tabular text-right">
                    {l.pushPending && l.productId ? 'Atualizando…' : formatNumber(l.mlQuantity, 0)}
                  </TD>
                  <TD label="Produto">
                    {l.product ? (
                      <Link to={`/produtos/${l.product.id}`} className="hover:underline">
                        {l.product.name}
                      </Link>
                    ) : l.isFull ? (
                      <span className="text-muted-foreground">Estoque no Full</span>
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
          {linking && <LinkForm listing={linking} onDone={() => setLinking(null)} />}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function LinkForm({ listing, onDone }: { listing: MlListing; onDone: () => void }) {
  const products = useProductOptions();
  const [productId, setProductId] = useState(listing.suggestedProduct?.id ?? '');
  const [source, setSource] = useState<MlLinkSource>('mercado_livre');
  const product =
    products.data?.find((p) => p.id === productId) ??
    (listing.suggestedProduct?.id === productId ? listing.suggestedProduct : null);
  const link = useAction(
    () => http.put(`${BASE}/listings/${listing.id}/product`, { productId, source }),
    { invalidate: INVALIDATE, success: 'Anúncio vinculado.', onSuccess: onDone },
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
                ? 'Com estoque zero, o Mercado Livre pausa o anúncio.'
                : 'O anúncio passa a ter a quantidade do Filametris.'
              : 'O estoque do produto passa a ter a quantidade do anúncio.'
          }
        >
          {(p) => (
            <NativeSelect
              {...p}
              value={source}
              onChange={(e) => setSource(e.target.value as MlLinkSource)}
            >
              <option value="mercado_livre">
                Do anúncio: {formatNumber(listing.mlQuantity, 0)}
              </option>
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
