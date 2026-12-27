import { Archive, ArchiveRestore, Box, Copy, Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useConfirm } from '@/components/confirm';
import { StoredImage } from '@/components/files';
import { ArchivedToggle, Pagination, SearchInput } from '@/components/list-controls';
import { EmptyState, ErrorState, LoadingRows, PageHeader, StatusBadge } from '@/components/page';
import { ColorSwatch } from '@/components/colors-manager';
import { StockValue } from '@/components/stock-value';
import { RowActions } from '@/components/row-actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { NativeSelect } from '@/components/ui/input';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/misc';
import { http } from '@/lib/api';
import { useDebounced } from '@/lib/hooks';
import { PRODUCT_STATUS } from '@/lib/labels';
import { useAction, useList, useProductCategories } from '@/lib/queries';
import type { Product } from '@/lib/types';

export default function ProductsPage() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [kind, setKind] = useState('');
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [withoutSku, setWithoutSku] = useState(false);
  const [lowStock, setLowStock] = useState(false);
  const categories = useProductCategories();
  const debounced = useDebounced(search);
  const { data, isLoading, error, refetch } = useList<Product>('products', {
    search: debounced || undefined,
    categoryId: categoryId || undefined,
    isKit: kind === '' ? undefined : kind === 'kit',
    archived,
    withoutSku: withoutSku || undefined,
    lowStock: lowStock || undefined,
    page,
  });
  // Products saved before category and color were required (they still have no SKU).
  const missing = useList<Product>('products', { withoutSku: true, archived: false, pageSize: 1 });
  const missingCount = missing.data?.meta.total ?? 0;
  const low = useList<Product>('products', { lowStock: true, archived: false, pageSize: 1 });
  const lowCount = low.data?.meta.total ?? 0;
  const invalidate = ['products', 'dashboard'];
  const duplicate = useAction((id: string) => http.post<Product>(`/products/${id}/duplicate`), {
    invalidate,
    success: 'Produto duplicado.',
    onSuccess: (p) => navigate(`/produtos/${p.id}/editar`),
  });
  const archive = useAction(
    ({ id, value }: { id: string; value: boolean }) =>
      http.post(`/products/${id}/${value ? 'archive' : 'restore'}`),
    { invalidate, success: 'Produto atualizado.' },
  );
  const del = useAction((id: string) => http.delete(`/products/${id}`), {
    invalidate,
    success: 'Produto excluído.',
  });

  return (
    <>
      <PageHeader
        title="Produtos"
        description="Catálogo do que você vende: peças, kits, arquivos de impressão e licenças."
        actions={
          <Button asChild>
            <Link to="/produtos/novo">
              <Plus /> Novo produto
            </Link>
          </Button>
        }
      />
      {(missingCount > 0 || withoutSku) && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
          <span>
            {missingCount === 1
              ? '1 produto ainda está sem SKU.'
              : `${missingCount} produtos ainda estão sem SKU.`}{' '}
            Edite cada um e escolha a categoria e a cor: o SKU é gerado ao salvar.
          </span>
          <Button
            size="sm"
            variant="outline"
            className="sm:ml-auto"
            onClick={() => {
              setWithoutSku(!withoutSku);
              setPage(1);
            }}
          >
            {withoutSku ? 'Mostrar todos' : 'Ver produtos sem SKU'}
          </Button>
        </div>
      )}
      {(lowCount > 0 || lowStock) && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
          <span>
            {lowCount === 1
              ? '1 produto está abaixo do estoque mínimo.'
              : `${lowCount} produtos estão abaixo do estoque mínimo.`}
          </span>
          <Button
            size="sm"
            variant="outline"
            className="sm:ml-auto"
            onClick={() => {
              setLowStock(!lowStock);
              setPage(1);
            }}
          >
            {lowStock ? 'Mostrar todos' : 'Ver estoque baixo'}
          </Button>
        </div>
      )}
      <Card>
        <CardContent className="grid gap-3 pt-5">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Buscar nome, SKU ou descrição"
            />
            <NativeSelect
              className="w-full sm:w-auto sm:max-w-60"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
              aria-label="Categoria"
            >
              <option value="">Todas as categorias</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              className="w-full sm:w-auto sm:max-w-60"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                setPage(1);
              }}
              aria-label="Tipo"
            >
              <option value="">Produtos e kits</option>
              <option value="single">Só produtos</option>
              <option value="kit">Só kits</option>
            </NativeSelect>
            <div className="sm:ml-auto">
              <ArchivedToggle
                checked={archived}
                onChange={(v) => {
                  setArchived(v);
                  setPage(1);
                }}
              />
            </div>
          </div>
          {error ? (
            <ErrorState error={error} onRetry={() => void refetch()} />
          ) : isLoading ? (
            <LoadingRows />
          ) : !data?.data.length ? (
            <EmptyState
              icon={Box}
              title={archived ? 'Nenhum produto arquivado' : 'Nenhum produto cadastrado'}
              action={
                !archived && (
                  <Button asChild>
                    <Link to="/produtos/novo">
                      <Plus /> Cadastrar produto
                    </Link>
                  </Button>
                )
              }
            />
          ) : (
            <Table stack>
              <THead>
                <TR>
                  <TH>Produto</TH>
                  <TH>SKU</TH>
                  <TH>Categoria</TH>
                  <TH>Cor</TH>
                  <TH className="text-right">Estoque</TH>
                  <TH>Status</TH>
                  <TH />
                </TR>
              </THead>
              <TBody>
                {data.data.map((p) => (
                  <TR key={p.id}>
                    <TD>
                      <Link to={`/produtos/${p.id}`} className="flex items-center gap-3">
                        <StoredImage
                          fileId={p.mainImageFileId}
                          alt=""
                          className="size-10 shrink-0 rounded-md"
                        />
                        <span className="min-w-0">
                          <span className="line-clamp-2 font-medium break-words hover:underline">
                            {p.name}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {p.isKit ? (
                              <Badge variant="secondary">Kit</Badge>
                            ) : (
                              `${p.piecesPerUnit} ${p.piecesPerUnit === 1 ? 'peça' : 'peças'}`
                            )}
                          </span>
                        </span>
                      </Link>
                    </TD>
                    <TD label="SKU" className="font-mono text-xs">
                      {p.sku ?? '—'}
                    </TD>
                    <TD label="Categoria" className="text-muted-foreground">
                      {p.category?.name ?? '—'}
                      {p.subcategory && <span className="text-xs"> / {p.subcategory.name}</span>}
                    </TD>
                    <TD label="Cor" className="text-muted-foreground">
                      {p.color ? (
                        <span className="inline-flex items-center gap-1.5">
                          <ColorSwatch color={p.color} /> {p.color.name}
                        </span>
                      ) : (
                        '—'
                      )}
                    </TD>
                    <TD label="Estoque" className="tabular text-right">
                      <StockValue product={p} />
                    </TD>
                    <TD label="Status">
                      <StatusBadge map={PRODUCT_STATUS} value={p.status} />
                    </TD>
                    <TD className="text-right">
                      <RowActions
                        actions={[
                          {
                            label: 'Ver detalhes',
                            icon: Eye,
                            onSelect: () => navigate(`/produtos/${p.id}`),
                          },
                          {
                            label: 'Editar',
                            icon: Pencil,
                            onSelect: () => navigate(`/produtos/${p.id}/editar`),
                          },
                          { label: 'Duplicar', icon: Copy, onSelect: () => duplicate.mutate(p.id) },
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
                                    'Produtos com projetos não podem ser excluídos; arquive-os.',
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
    </>
  );
}
