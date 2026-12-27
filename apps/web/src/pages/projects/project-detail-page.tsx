import type { PriceBreakdown, ProjectEvaluation } from '@filametris/calc-engine';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Copy,
  History,
  Lock,
  Pencil,
  RefreshCw,
  RotateCcw,
  Trash2,
  Layers,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { BackLink } from '@/components/back-link';
import { useConfirm } from '@/components/confirm';
import {
  EmptyState,
  ErrorState,
  LoadingRows,
  PageHeader,
  Stat,
  StatusBadge,
} from '@/components/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, NativeSelect } from '@/components/ui/input';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/misc';
import { EvaluationCards } from '@/features/projects/evaluation';
import { ProjectFilesCard } from '@/features/projects/project-files-card';
import { useReferenceData } from '@/features/projects/reference-data';
import { errorMessage, http } from '@/lib/api';
import {
  formatDate,
  formatDateTime,
  formatFraction,
  formatHours,
  formatMinutes,
  formatMoney,
  formatNumber,
  formatPercent,
  parseDecimal,
} from '@/lib/format';
import { LABOR_KIND_LABELS, PROJECT_STATUS, SCOPE_LABELS } from '@/lib/labels';
import { useAction, useDetail } from '@/lib/queries';
import type {
  Project,
  ProjectSaveResult,
  ProjectVersion,
  ReferenceDataResponse,
} from '@/lib/types';

const INVALIDATE = ['projects', 'products', 'dashboard'];

export default function ProjectDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { data: p, isLoading, error, refetch } = useDetail<Project>('projects', id);
  const refs = useReferenceData(id);
  const [version, setVersion] = useState<ProjectVersion | null>(null);
  const post = (action: string) => () => http.post<Project>(`/projects/${id}/${action}`);
  const finalize = useAction(post('finalize'), {
    invalidate: INVALIDATE,
    success: 'Projeto finalizado. Versão gravada.',
  });
  const recalc = useAction(post('recalculate'), {
    invalidate: INVALIDATE,
    success: 'Nova versão gerada com os valores atuais.',
  });
  const reopen = useAction(post('reopen'), {
    invalidate: INVALIDATE,
    success: 'Projeto reaberto para edição.',
  });
  const cancel = useAction(post('cancel'), {
    invalidate: INVALIDATE,
    success: 'Projeto cancelado.',
  });
  const duplicate = useAction(() => http.post<ProjectSaveResult>(`/projects/${id}/duplicate`), {
    invalidate: INVALIDATE,
    success: 'Projeto duplicado.',
    onSuccess: (r) => navigate(`/projetos/${r.project.id}/editar`),
  });
  const del = useAction(() => http.delete(`/projects/${id}`), {
    invalidate: INVALIDATE,
    success: 'Projeto excluído.',
    onSuccess: () => navigate('/projetos'),
  });

  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (isLoading || !p) return <LoadingRows rows={10} />;
  const evaluation = p.lastCalculation?.results;
  const editable = p.status === 'draft' || p.status === 'calculated';
  const primaryId = p.lastCalculation?.primaryProfileId ?? p.primaryProfileId;
  const primary = evaluation?.pricing.find((x) => x.id === primaryId);

  return (
    <>
      <PageHeader
        back={<BackLink to="/projetos" label="Projetos" />}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {p.name} <StatusBadge map={PROJECT_STATUS} value={p.status} />
          </span>
        }
        description={
          <>
            {formatDate(p.projectDate)}
            {p.product && (
              <>
                {' · '}
                <Link to={`/produtos/${p.product.id}`} className="text-primary hover:underline">
                  {p.product.name}
                </Link>
              </>
            )}
            {' · '}
            {p.commercialUnits} {p.commercialUnits === 1 ? 'unidade' : 'unidades'},{' '}
            {p.physicalPieces} {p.physicalPieces === 1 ? 'peça' : 'peças'}
          </>
        }
        actions={
          <>
            {editable && (
              <Button variant="outline" asChild>
                <Link to={`/projetos/${p.id}/editar`}>
                  <Pencil /> Editar
                </Link>
              </Button>
            )}
            {p.status !== 'cancelled' && (
              <Button variant="outline" asChild>
                <Link to={`/impressoes?projeto=${p.id}`}>
                  <Layers /> Lançar impressão
                </Link>
              </Button>
            )}
            <Button variant="outline" onClick={() => duplicate.mutate(undefined)}>
              <Copy /> Duplicar
            </Button>
            {p.status === 'calculated' && (
              <Button
                onClick={async () => {
                  if (
                    await confirm({
                      title: 'Finalizar o projeto?',
                      description:
                        'Os custos e preços atuais ficam gravados numa versão que não muda mais, mesmo que os cadastros mudem.',
                      confirmLabel: 'Finalizar',
                    })
                  )
                    finalize.mutate(undefined);
                }}
              >
                <CheckCircle2 /> Finalizar
              </Button>
            )}
            {p.status === 'finalized' && (
              <>
                <Button
                  variant="outline"
                  onClick={async () => {
                    if (
                      await confirm({
                        title: 'Recalcular com os valores atuais?',
                        description: 'Gera uma nova versão. As anteriores continuam disponíveis.',
                        confirmLabel: 'Recalcular',
                      })
                    )
                      recalc.mutate(undefined);
                  }}
                >
                  <RefreshCw /> Recalcular
                </Button>
                <Button variant="outline" onClick={() => reopen.mutate(undefined)}>
                  <RotateCcw /> Reabrir
                </Button>
              </>
            )}
            {p.status === 'cancelled' && (
              <Button variant="outline" onClick={() => reopen.mutate(undefined)}>
                <RotateCcw /> Reabrir
              </Button>
            )}
            {p.status !== 'cancelled' && (
              <Button
                variant="ghost"
                onClick={async () => {
                  if (
                    await confirm({
                      title: 'Cancelar o projeto?',
                      confirmLabel: 'Cancelar projeto',
                    })
                  )
                    cancel.mutate(undefined);
                }}
              >
                <Ban /> Cancelar
              </Button>
            )}
            {!p.currentVersionId && (
              <Button
                variant="ghost"
                className="text-destructive"
                onClick={async () => {
                  if (
                    await confirm({
                      title: `Excluir "${p.name}"?`,
                      confirmLabel: 'Excluir',
                      destructive: true,
                    })
                  )
                    del.mutate(undefined);
                }}
              >
                <Trash2 /> Excluir
              </Button>
            )}
          </>
        }
      />
      {p.status === 'draft' && (
        <div className="mb-6 flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          Rascunho: faltam dados para calcular. Edite o projeto e complete as etapas.
        </div>
      )}
      {p.status === 'finalized' && (
        <div className="mb-6 flex items-start gap-2 rounded-lg border bg-muted/50 p-3 text-sm">
          <Lock className="mt-0.5 size-4 shrink-0" />
          Finalizado em {formatDateTime(p.finalizedAt)}. Os valores abaixo são da versão gravada e
          não mudam com os cadastros.
        </div>
      )}
      {evaluation ? (
        <div className="grid gap-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KPI label="Custo do lote" value={formatMoney(evaluation.cost.costs.total)} />
            <KPI label="Custo por unidade" value={formatMoney(evaluation.cost.costs.perUnit)} />
            <KPI
              label={`Preço (${primary?.name ?? 'principal'})`}
              value={primary?.ok ? formatMoney(primary.result.unitPrice) : '—'}
            />
            <KPI
              label="Lucro por unidade"
              value={primary?.ok ? formatMoney(primary.result.unitProfit) : '—'}
              hint={
                primary?.ok ? `margem ${formatFraction(primary.result.effectiveMargin)}` : undefined
              }
            />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <EvaluationCards evaluation={evaluation} primaryProfileId={primaryId} />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <LinesCard project={p} evaluation={evaluation} refs={refs.data} />
            <div className="grid content-start gap-6">
              <SimulationCard project={p} evaluation={evaluation} />
              <VersionsCard projectId={p.id} onOpen={setVersion} />
            </div>
          </div>
        </div>
      ) : (
        <EmptyState
          title="Ainda sem cálculo"
          description="Complete o projeto para ver custos e preços."
          action={
            editable && (
              <Button asChild>
                <Link to={`/projetos/${p.id}/editar`}>Completar projeto</Link>
              </Button>
            )
          }
        />
      )}
      <div className="mt-6">
        <ProjectFilesCard projectId={p.id} hasProduct={!!p.productId} />
      </div>
      {p.notes && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Observações</CardTitle>
          </CardHeader>
          <CardContent className="whitespace-pre-line text-sm text-muted-foreground">
            {p.notes}
          </CardContent>
        </Card>
      )}
      <Dialog open={!!version} onOpenChange={(o) => !o && setVersion(null)}>
        <DialogContent className="max-w-4xl">
          {version && (
            <>
              <DialogHeader>
                <DialogTitle>Versão {version.versionNumber}</DialogTitle>
                <DialogDescription>
                  Gravada em {formatDateTime(version.createdAt)} (
                  {version.reason === 'finalize' ? 'finalização' : 'recálculo'}) · motor de cálculo{' '}
                  {version.snapshot.engineVersion}
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 lg:grid-cols-2">
                <EvaluationCards
                  evaluation={version.snapshot.evaluation}
                  primaryProfileId={primaryId}
                />
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function KPI({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="tabular mt-1 text-xl font-semibold">{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </Card>
  );
}

function LinesCard({
  project,
  evaluation,
  refs,
}: {
  project: Project;
  evaluation: ProjectEvaluation;
  refs?: ReferenceDataResponse;
}) {
  const l = project.lines;
  const lines = evaluation.cost.lines;
  if (!l) return null;
  const unitCode = (id: string) => refs?.units[id]?.code ?? '';
  return (
    <Card>
      <CardHeader>
        <CardTitle>Composição do custo</CardTitle>
        <CardDescription>
          Taxa de falha {formatPercent(evaluation.parameters.failureRatePct)} · mão de obra{' '}
          {formatMoney(evaluation.parameters.laborCostPerHour)}/h · energia{' '}
          {formatMoney(evaluation.parameters.energyCostPerKwh)}/kWh
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5 text-sm">
        {!!l.prints.length && (
          <div>
            <p className="mb-1 font-medium">Impressão</p>
            <Table>
              <TBody>
                {l.prints.map((x, i) => (
                  <TR key={i}>
                    <TD className="pl-0">
                      {lines.prints[i]?.label ?? 'Valores manuais'}
                      <p className="text-xs text-muted-foreground">
                        {x.cycles} × ({formatNumber(x.gramsPerCycle, 2)} g,{' '}
                        {formatMinutes(x.minutesPerCycle)}) ={' '}
                        {formatNumber(lines.prints[i]?.totalGrams, 1)} g,{' '}
                        {formatHours(lines.prints[i]?.totalHours)}
                      </p>
                    </TD>
                    <TD className="tabular pr-0 text-right">
                      {formatMoney(lines.prints[i]?.subtotal)}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        )}
        {!!l.labor.length && (
          <div>
            <p className="mb-1 font-medium">Mão de obra</p>
            <Table>
              <TBody>
                {l.labor.map((x, i) => (
                  <TR key={i}>
                    <TD className="pl-0">
                      {LABOR_KIND_LABELS[x.kind]}
                      {x.description && ` · ${x.description}`}
                      <p className="text-xs text-muted-foreground">
                        {formatMinutes(x.minutes)} {SCOPE_LABELS[x.scope]?.toLowerCase()} ·{' '}
                        {formatMinutes(lines.labor[i]?.batchMinutes)} no lote
                      </p>
                    </TD>
                    <TD className="tabular pr-0 text-right">
                      {formatMoney(lines.labor[i]?.totalCost)}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        )}
        {!!(l.supplies.length || l.packagings.length) && (
          <div>
            <p className="mb-1 font-medium">Insumos e embalagens</p>
            <Table>
              <TBody>
                {l.supplies.map((x, i) => (
                  <TR key={`s${i}`}>
                    <TD className="pl-0">
                      {lines.supplies[i]?.label}
                      <p className="text-xs text-muted-foreground">
                        {formatNumber(x.quantity, 4)} {unitCode(x.unitId)}{' '}
                        {SCOPE_LABELS[x.scope]?.toLowerCase()}
                      </p>
                    </TD>
                    <TD className="tabular pr-0 text-right">
                      {formatMoney(lines.supplies[i]?.totalCost)}
                    </TD>
                  </TR>
                ))}
                {l.packagings.map((x, i) => (
                  <TR key={`p${i}`}>
                    <TD className="pl-0">
                      {lines.packagings[i]?.label}
                      <p className="text-xs text-muted-foreground">
                        {formatNumber(x.quantity, 2)} {SCOPE_LABELS[x.scope]?.toLowerCase()}
                      </p>
                    </TD>
                    <TD className="tabular pr-0 text-right">
                      {formatMoney(lines.packagings[i]?.totalCost)}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        )}
        {!!l.additionalCosts.length && (
          <div>
            <p className="mb-1 font-medium">Custos adicionais</p>
            <Table>
              <TBody>
                {l.additionalCosts.map((x, i) => (
                  <TR key={i}>
                    <TD className="pl-0">
                      {x.description}
                      <p className="text-xs text-muted-foreground">
                        {formatNumber(x.quantity, 2)} × {formatMoney(x.unitAmount)}{' '}
                        {SCOPE_LABELS[x.scope]?.toLowerCase()}
                      </p>
                    </TD>
                    <TD className="tabular pr-0 text-right">
                      {formatMoney(lines.additionalCosts[i]?.totalCost)}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function SimulationCard({
  project,
  evaluation,
}: {
  project: Project;
  evaluation: ProjectEvaluation;
}) {
  const profiles = evaluation.pricing;
  const [profileId, setProfileId] = useState(
    project.lastCalculation?.primaryProfileId ?? profiles[0]?.id ?? '',
  );
  const [price, setPrice] = useState('');
  const parsed = parseDecimal(price);
  const sim = useQuery({
    queryKey: ['projects', 'simulate', project.id, project.lastCalculationId, profileId, parsed],
    queryFn: () =>
      http.post<PriceBreakdown>(`/projects/${project.id}/simulate`, {
        profileId,
        unitPrice: parsed,
      }),
    enabled: !!parsed && !!profileId,
    retry: false,
  });
  const r = sim.data;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Simular preço</CardTitle>
        <CardDescription>Veja o lucro real com um preço que você escolher.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-2 sm:grid-cols-2">
          <NativeSelect
            value={profileId}
            onChange={(e) => setProfileId(e.target.value)}
            aria-label="Canal de venda"
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </NativeSelect>
          <Input
            inputMode="decimal"
            placeholder="Preço por unidade (R$)"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            aria-label="Preço por unidade"
          />
        </div>
        {sim.error ? (
          <p className="text-sm text-destructive">{errorMessage(sim.error)}</p>
        ) : r ? (
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <Stat
              label="Lucro por unidade"
              value={
                <span className={r.isLoss ? 'text-destructive' : 'text-success'}>
                  {formatMoney(r.unitProfit)}
                </span>
              }
            />
            <Stat label="Margem real" value={formatFraction(r.effectiveMargin)} />
            <Stat label="Lucro do lote" value={formatMoney(r.totalProfit)} />
            <Stat label="Taxas/un." value={formatMoney(r.feeAmount)} />
            <Stat label="Impostos/un." value={formatMoney(r.taxAmount)} />
            <Stat
              label="Frete e outros/un."
              value={formatMoney(Number(r.shippingPerUnit) + Number(r.otherFixedCostsPerUnit))}
            />
            <Stat label="Você recebe/un." value={formatMoney(r.netRevenue)} />
            <Stat label="Preço mínimo" value={formatMoney(r.minimumPrice)} />
          </dl>
        ) : null}
      </CardContent>
    </Card>
  );
}

function VersionsCard({
  projectId,
  onOpen,
}: {
  projectId: string;
  onOpen: (v: ProjectVersion) => void;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ['projects', 'versions', projectId],
    queryFn: async () =>
      (await http.get<{ data: ProjectVersion[] }>(`/projects/${projectId}/versions`)).data,
  });
  const list = data ?? [];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="size-4" /> Versões
        </CardTitle>
        <CardDescription>Gravadas ao finalizar ou recalcular. Não mudam depois.</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <LoadingRows rows={2} />
        ) : !list.length ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma versão ainda. Finalize o projeto para gravar a primeira.
          </p>
        ) : (
          <Table stack>
            <THead>
              <TR>
                <TH>Versão</TH>
                <TH>Data</TH>
                <TH className="text-right">Custo/un.</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {list.map((v) => (
                <TR key={v.id}>
                  <TD>
                    v{v.versionNumber}{' '}
                    <Badge variant="outline">
                      {v.reason === 'finalize' ? 'Finalização' : 'Recálculo'}
                    </Badge>
                  </TD>
                  <TD label="Data" className="tabular text-sm">
                    {formatDateTime(v.createdAt)}
                  </TD>
                  <TD label="Custo/un." className="tabular text-right">
                    {formatMoney(v.snapshot.evaluation.cost.costs.perUnit)}
                  </TD>
                  <TD className="text-right">
                    <Button variant="ghost" size="sm" onClick={() => onOpen(v)}>
                      Ver
                    </Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
