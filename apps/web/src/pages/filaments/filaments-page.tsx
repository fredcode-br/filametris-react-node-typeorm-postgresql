import { useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Copy, Disc3, Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useConfirm } from '@/components/confirm';
import { ArchivedToggle, Pagination, SearchInput } from '@/components/list-controls';
import { EmptyState, ErrorState, LoadingRows, PageHeader } from '@/components/page';
import { RowActions } from '@/components/row-actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { NativeSelect } from '@/components/ui/input';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/misc';
import { http } from '@/lib/api';
import { formatMoney, formatUnitCost } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { COST_DEPENDENTS, useAction, useList, useMaterials } from '@/lib/queries';
import type { Filament } from '@/lib/types';
import { FilamentForm } from './filament-form';

export function ColorDot({ hex, className }: { hex: string | null; className?: string }) {
  return (
    <span
      className={`inline-block size-4 shrink-0 rounded-full border ${className ?? ''}`}
      style={{ background: hex ?? 'transparent' }}
      aria-hidden
    />
  );
}

export default function FilamentsPage() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [materialId, setMaterialId] = useState('');
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Filament | 'new' | null>(null);
  const materials = useMaterials();
  const debounced = useDebounced(search);
  const { data, isLoading, error, refetch } = useList<Filament>('filaments', {
    search: debounced || undefined,
    materialId: materialId || undefined,
    archived,
    page,
  });
  const invalidate = ['filaments', ...COST_DEPENDENTS];
  const duplicate = useAction((id: string) => http.post<Filament>(`/filaments/${id}/duplicate`), {
    invalidate,
    success: 'Filamento duplicado.',
    onSuccess: (f) => setEditing(f),
  });
  const archive = useAction(
    ({ id, value }: { id: string; value: boolean }) =>
      http.post(`/filaments/${id}/${value ? 'archive' : 'restore'}`),
    { invalidate, success: 'Filamento atualizado.' },
  );
  const del = useAction((id: string) => http.delete(`/filaments/${id}`), {
    invalidate,
    success: 'Filamento excluído.',
  });

  return (
    <>
      <PageHeader
        title="Filamentos"
        description="Preço por grama calculado pela média ponderada das compras."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus /> Novo filamento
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
              placeholder="Buscar nome, cor ou fabricante"
            />
            <NativeSelect
              className="w-full sm:w-auto sm:max-w-60"
              value={materialId}
              onChange={(e) => {
                setMaterialId(e.target.value);
                setPage(1);
              }}
              aria-label="Material"
            >
              <option value="">Todos os materiais</option>
              {materials.data?.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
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
                label="Ver arquivados"
              />
            </div>
          </div>
          {error ? (
            <ErrorState error={error} onRetry={() => void refetch()} />
          ) : isLoading ? (
            <LoadingRows />
          ) : !data?.data.length ? (
            <EmptyState
              icon={Disc3}
              title={archived ? 'Nenhum filamento arquivado' : 'Nenhum filamento cadastrado'}
              description="Cadastre os filamentos que você usa para calcular o custo de cada grama."
              action={
                !archived && (
                  <Button onClick={() => setEditing('new')}>
                    <Plus /> Cadastrar filamento
                  </Button>
                )
              }
            />
          ) : (
            <Table stack>
              <THead>
                <TR>
                  <TH>Filamento</TH>
                  <TH>Material</TH>
                  <TH className="text-right">Preço do rolo</TH>
                  <TH className="text-right">Preço/kg</TH>
                  <TH className="text-right">Preço/g</TH>
                  <TH />
                </TR>
              </THead>
              <TBody>
                {data.data.map((f) => (
                  <TR key={f.id}>
                    <TD>
                      <Link
                        to={`/filamentos/${f.id}`}
                        className="flex items-center gap-2 font-medium hover:underline"
                      >
                        <ColorDot hex={f.colorHex} />
                        <span className="truncate">{f.name}</span>
                      </Link>
                      <p className="pl-6 text-xs text-muted-foreground">
                        {[f.manufacturer, f.colorName].filter(Boolean).join(' · ')}
                      </p>
                    </TD>
                    <TD label="Material">
                      <Badge variant="secondary">{f.material?.name}</Badge>
                    </TD>
                    <TD label="Preço do rolo" className="tabular text-right">
                      {formatMoney(f.spoolPrice)}
                    </TD>
                    <TD label="Preço/kg" className="tabular text-right">
                      {formatMoney(f.derived.pricePerKg)}
                      {f.derived.priceSource !== 'spool' && (
                        <p className="text-xs text-muted-foreground">
                          {f.derived.priceSource === 'average' ? 'média das compras' : 'manual'}
                        </p>
                      )}
                    </TD>
                    <TD label="Preço/g" className="tabular text-right font-medium">
                      {formatUnitCost(f.derived.pricePerGram)}
                    </TD>
                    <TD className="text-right">
                      <RowActions
                        actions={[
                          {
                            label: 'Ver detalhes',
                            icon: Eye,
                            onSelect: () => navigate(`/filamentos/${f.id}`),
                          },
                          { label: 'Editar', icon: Pencil, onSelect: () => setEditing(f) },
                          { label: 'Duplicar', icon: Copy, onSelect: () => duplicate.mutate(f.id) },
                          {
                            label: 'Arquivar',
                            icon: Archive,
                            hidden: !!f.archivedAt,
                            onSelect: () => archive.mutate({ id: f.id, value: true }),
                          },
                          {
                            label: 'Restaurar',
                            icon: ArchiveRestore,
                            hidden: !f.archivedAt,
                            onSelect: () => archive.mutate({ id: f.id, value: false }),
                          },
                          {
                            label: 'Excluir',
                            icon: Trash2,
                            destructive: true,
                            separatorBefore: true,
                            onSelect: async () => {
                              if (
                                await confirm({
                                  title: `Excluir "${f.name}"?`,
                                  description:
                                    'Filamentos usados em projetos não podem ser excluídos; arquive-os.',
                                  confirmLabel: 'Excluir',
                                  destructive: true,
                                })
                              )
                                del.mutate(f.id);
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
            <FilamentForm
              key={editing === 'new' ? 'new' : editing.id}
              filament={editing === 'new' ? null : editing}
              onDone={(saved) => {
                setEditing(null);
                if (saved) void qc.invalidateQueries({ queryKey: ['filaments'] });
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
