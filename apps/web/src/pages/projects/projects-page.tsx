import { Copy, Eye, FolderKanban, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useConfirm } from '@/components/confirm';
import { Pagination, SearchInput } from '@/components/list-controls';
import { EmptyState, ErrorState, LoadingRows, PageHeader, StatusBadge } from '@/components/page';
import { RowActions } from '@/components/row-actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { NativeSelect } from '@/components/ui/input';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/misc';
import { http } from '@/lib/api';
import { PROJECT_STATUSES } from '@filametris/shared';
import { formatDate, formatMoney } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { PROJECT_STATUS } from '@/lib/labels';
import { useAction, useList } from '@/lib/queries';
import type { Project, ProjectSaveResult } from '@/lib/types';

export default function ProjectsPage() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const debounced = useDebounced(search);
  const { data, isLoading, error, refetch } = useList<Project>('projects', {
    search: debounced || undefined,
    status: status || undefined,
    page,
    sort: 'projectDate',
    order: 'desc',
  });
  const duplicate = useAction(
    (id: string) => http.post<ProjectSaveResult>(`/projects/${id}/duplicate`),
    {
      invalidate: ['projects'],
      success: 'Projeto duplicado.',
      onSuccess: (r) => navigate(`/projetos/${r.project.id}/editar`),
    },
  );
  const del = useAction((id: string) => http.delete(`/projects/${id}`), {
    invalidate: ['projects', 'dashboard', 'products'],
    success: 'Projeto excluído.',
  });

  return (
    <>
      <PageHeader
        title="Projetos"
        description="Cada projeto é um lote de produção com custo e preço calculados."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/calculadora">Calculadora rápida</Link>
            </Button>
            <Button asChild>
              <Link to="/projetos/novo">
                <Plus /> Novo projeto
              </Link>
            </Button>
          </>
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
              placeholder="Buscar projeto"
            />
            <NativeSelect
              className="w-full sm:w-auto sm:max-w-60"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              aria-label="Status"
            >
              <option value="">Todos os status</option>
              {PROJECT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {PROJECT_STATUS[s]?.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          {error ? (
            <ErrorState error={error} onRetry={() => void refetch()} />
          ) : isLoading ? (
            <LoadingRows />
          ) : !data?.data.length ? (
            <EmptyState
              icon={FolderKanban}
              title="Nenhum projeto"
              description="Crie um projeto para calcular o custo de um lote e o preço de venda em cada canal."
              action={
                <Button asChild>
                  <Link to="/projetos/novo">
                    <Plus /> Criar projeto
                  </Link>
                </Button>
              }
            />
          ) : (
            <Table stack>
              <THead>
                <TR>
                  <TH>Projeto</TH>
                  <TH>Data</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Unidades</TH>
                  <TH className="text-right">Custo/un.</TH>
                  <TH className="text-right">Preço/un.</TH>
                  <TH className="text-right">Lucro do lote</TH>
                  <TH />
                </TR>
              </THead>
              <TBody>
                {data.data.map((p) => {
                  const c = p.lastCalculation;
                  return (
                    <TR key={p.id}>
                      <TD>
                        <Link to={`/projetos/${p.id}`} className="font-medium hover:underline">
                          {p.name}
                        </Link>
                        <p className="flex items-center gap-1 text-xs text-muted-foreground">
                          {p.product?.name}
                          {p.origin === 'quick_calculator' && (
                            <Badge variant="outline">Calculadora</Badge>
                          )}
                        </p>
                      </TD>
                      <TD label="Data" className="tabular">
                        {formatDate(p.projectDate)}
                      </TD>
                      <TD label="Status">
                        <StatusBadge map={PROJECT_STATUS} value={p.status} />
                      </TD>
                      <TD label="Unidades" className="tabular text-right">
                        {p.commercialUnits}
                      </TD>
                      <TD label="Custo/un." className="tabular text-right">
                        {formatMoney(c?.unitCost)}
                      </TD>
                      <TD label="Preço/un." className="tabular text-right">
                        {c?.primaryPrice && Number(c.primaryPrice) > 0
                          ? formatMoney(Number(c.primaryPrice) / p.commercialUnits)
                          : '—'}
                      </TD>
                      <TD label="Lucro do lote" className="tabular text-right font-medium">
                        {formatMoney(c?.primaryProfit)}
                      </TD>
                      <TD className="text-right">
                        <RowActions
                          actions={[
                            {
                              label: 'Ver',
                              icon: Eye,
                              onSelect: () => navigate(`/projetos/${p.id}`),
                            },
                            {
                              label: 'Editar',
                              icon: Pencil,
                              hidden: p.status === 'finalized' || p.status === 'cancelled',
                              onSelect: () => navigate(`/projetos/${p.id}/editar`),
                            },
                            {
                              label: 'Duplicar',
                              icon: Copy,
                              onSelect: () => duplicate.mutate(p.id),
                            },
                            {
                              label: 'Excluir',
                              icon: Trash2,
                              destructive: true,
                              separatorBefore: true,
                              hidden: !!p.currentVersionId,
                              onSelect: async () => {
                                if (
                                  await confirm({
                                    title: `Excluir "${p.name}"?`,
                                    description:
                                      'Projetos com versões finalizadas não podem ser excluídos; cancele-os.',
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
    </>
  );
}
