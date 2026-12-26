import { Archive, ArchiveRestore, Copy, Eye, Pencil, Plus, Trash2, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useConfirm } from '@/components/confirm';
import { ArchivedToggle, Pagination, SearchInput } from '@/components/list-controls';
import { EmptyState, ErrorState, LoadingRows, PageHeader } from '@/components/page';
import { RowActions } from '@/components/row-actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { NativeSelect } from '@/components/ui/input';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/misc';
import { http } from '@/lib/api';
import { formatDate, formatUnitCost } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { COST_DEPENDENTS, useAction, useList, useSupplyCategories } from '@/lib/queries';
import type { Supply } from '@/lib/types';
import { SupplyForm } from './supply-form';

const INVALIDATE = ['supplies', ...COST_DEPENDENTS];

export default function SuppliesPage() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Supply | 'new' | null>(null);
  const categories = useSupplyCategories();
  const debounced = useDebounced(search);
  const { data, isLoading, error, refetch } = useList<Supply>('supplies', {
    search: debounced || undefined,
    categoryId: categoryId || undefined,
    archived,
    page,
  });
  const duplicate = useAction((id: string) => http.post<Supply>(`/supplies/${id}/duplicate`), {
    invalidate: INVALIDATE,
    success: 'Insumo duplicado.',
    onSuccess: (s) => setEditing(s),
  });
  const archive = useAction(
    ({ id, value }: { id: string; value: boolean }) =>
      http.post(`/supplies/${id}/${value ? 'archive' : 'restore'}`),
    { invalidate: INVALIDATE, success: 'Insumo atualizado.' },
  );
  const del = useAction((id: string) => http.delete(`/supplies/${id}`), {
    invalidate: INVALIDATE,
    success: 'Insumo excluído.',
  });

  return (
    <>
      <PageHeader
        title="Insumos"
        description="Tudo o que entra no produto além do filamento: ímãs, tintas, parafusos, etiquetas."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus /> Novo insumo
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
              placeholder="Buscar insumo ou fornecedor"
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
              icon={Wrench}
              title={archived ? 'Nenhum insumo arquivado' : 'Nenhum insumo cadastrado'}
              action={
                !archived && (
                  <Button onClick={() => setEditing('new')}>
                    <Plus /> Cadastrar insumo
                  </Button>
                )
              }
            />
          ) : (
            <Table stack>
              <THead>
                <TR>
                  <TH>Insumo</TH>
                  <TH>Categoria</TH>
                  <TH>Última compra</TH>
                  <TH className="text-right">Custo unitário</TH>
                  <TH />
                </TR>
              </THead>
              <TBody>
                {data.data.map((s) => (
                  <TR key={s.id}>
                    <TD>
                      <Link to={`/insumos/${s.id}`} className="font-medium hover:underline">
                        {s.name}
                      </Link>
                      {s.supplierName && (
                        <p className="text-xs text-muted-foreground">{s.supplierName}</p>
                      )}
                    </TD>
                    <TD label="Categoria" className="text-muted-foreground">
                      {s.category?.name ?? '—'}
                    </TD>
                    <TD label="Última compra" className="tabular text-sm">
                      {s.derived.lastPurchase
                        ? formatDate(s.derived.lastPurchase.purchasedOn)
                        : '—'}
                    </TD>
                    <TD label="Custo unitário" className="tabular text-right font-medium">
                      {s.derived.unitCost ? (
                        <>
                          {formatUnitCost(s.derived.unitCost)}
                          <span className="font-normal text-muted-foreground">/{s.unit.code}</span>
                        </>
                      ) : (
                        <span className="text-xs font-normal text-warning">sem custo</span>
                      )}
                    </TD>
                    <TD className="text-right">
                      <RowActions
                        actions={[
                          {
                            label: 'Ver compras',
                            icon: Eye,
                            onSelect: () => navigate(`/insumos/${s.id}`),
                          },
                          { label: 'Editar', icon: Pencil, onSelect: () => setEditing(s) },
                          { label: 'Duplicar', icon: Copy, onSelect: () => duplicate.mutate(s.id) },
                          {
                            label: 'Arquivar',
                            icon: Archive,
                            hidden: !!s.archivedAt,
                            onSelect: () => archive.mutate({ id: s.id, value: true }),
                          },
                          {
                            label: 'Restaurar',
                            icon: ArchiveRestore,
                            hidden: !s.archivedAt,
                            onSelect: () => archive.mutate({ id: s.id, value: false }),
                          },
                          {
                            label: 'Excluir',
                            icon: Trash2,
                            destructive: true,
                            separatorBefore: true,
                            onSelect: async () => {
                              if (
                                await confirm({
                                  title: `Excluir "${s.name}"?`,
                                  description:
                                    'Insumos usados em embalagens ou projetos não podem ser excluídos; arquive-os.',
                                  confirmLabel: 'Excluir',
                                  destructive: true,
                                })
                              )
                                del.mutate(s.id);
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
        <DialogContent className="max-w-2xl">
          {editing && (
            <SupplyForm
              key={editing === 'new' ? 'new' : editing.id}
              supply={editing === 'new' ? null : editing}
              onDone={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
