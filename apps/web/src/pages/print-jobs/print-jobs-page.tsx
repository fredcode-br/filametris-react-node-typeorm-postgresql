import { zodResolver } from '@hookform/resolvers/zod';
import { PRINT_JOB_STATUSES, printJobPostStockSchema, printJobSchema } from '@filametris/shared';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Layers, PackagePlus, Pencil, Plus, Trash2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import type { z } from 'zod';
import { useConfirm } from '@/components/confirm';
import { Field, handleFormError } from '@/components/form';
import { Pagination, SearchInput } from '@/components/list-controls';
import { EmptyState, ErrorState, LoadingRows, PageHeader, StatusBadge } from '@/components/page';
import { RowActions } from '@/components/row-actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { formatDateTime, formatNumber } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { PRINT_JOB_STATUS } from '@/lib/labels';
import { useAction, useDetail, useList, usePrinterOptions } from '@/lib/queries';
import type { PrintJob, Project } from '@/lib/types';

const INVALIDATE = ['print-jobs', 'products', 'ml-listings'];

type Editing = { job: PrintJob | null; finishing?: boolean; projectId?: string };

export default function PrintJobsPage() {
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  // "Lançar impressão" on a project opens the form with it selected.
  const [editing, setEditing] = useState<Editing | null>(() => {
    const projectId = params.get('projeto');
    return projectId ? { job: null, projectId } : null;
  });
  const [posting, setPosting] = useState<PrintJob | null>(null);
  const debounced = useDebounced(search);
  const { data, isLoading, error, refetch } = useList<PrintJob>('print-jobs', {
    search: debounced || undefined,
    status: status === 'pendingStock' ? undefined : status || undefined,
    pendingStock: status === 'pendingStock' || undefined,
    page,
    sort: 'startedAt',
    order: 'desc',
  });
  const reverse = useAction((id: string) => http.delete(`/print-jobs/${id}/stock`), {
    invalidate: INVALIDATE,
    success: 'Lançamento estornado.',
  });
  const del = useAction((id: string) => http.delete(`/print-jobs/${id}`), {
    invalidate: INVALIDATE,
    success: 'Impressão excluída.',
  });
  const close = () => {
    setEditing(null);
    if (params.has('projeto')) setParams({}, { replace: true });
  };

  return (
    <>
      <PageHeader
        title="Impressões"
        description="Registre cada impressão de um projeto e lance o resultado no estoque."
        actions={
          <Button onClick={() => setEditing({ job: null })}>
            <Plus /> Nova impressão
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
              placeholder="Buscar projeto, produto ou SKU"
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
              {PRINT_JOB_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {PRINT_JOB_STATUS[s]?.label}
                </option>
              ))}
              <option value="pendingStock">Falta lançar no estoque</option>
            </NativeSelect>
          </div>
          {error ? (
            <ErrorState error={error} onRetry={() => void refetch()} />
          ) : isLoading ? (
            <LoadingRows />
          ) : !data?.data.length ? (
            <EmptyState
              icon={Layers}
              title="Nenhuma impressão encontrada"
              description="Lance uma impressão escolhendo um projeto já cadastrado."
              action={
                <Button onClick={() => setEditing({ job: null })}>
                  <Plus /> Lançar impressão
                </Button>
              }
            />
          ) : (
            <Table stack>
              <THead>
                <TR>
                  <TH>Projeto</TH>
                  <TH>Status</TH>
                  <TH>Impressora</TH>
                  <TH>Início</TH>
                  <TH className="text-right">Peças</TH>
                  <TH>Estoque</TH>
                  <TH />
                </TR>
              </THead>
              <TBody>
                {data.data.map((j) => (
                  <TR key={j.id}>
                    <TD>
                      <Link
                        to={`/projetos/${j.projectId}`}
                        className="line-clamp-2 font-medium break-words hover:underline"
                      >
                        {j.project.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {j.product
                          ? [j.product.name, j.product.sku].filter(Boolean).join(' · ')
                          : 'Projeto sem produto'}
                      </p>
                    </TD>
                    <TD label="Status">
                      <StatusBadge map={PRINT_JOB_STATUS} value={j.status} />
                    </TD>
                    <TD label="Impressora" className="text-muted-foreground">
                      {j.printer?.name ?? '—'}
                    </TD>
                    <TD label="Início" className="tabular text-sm">
                      {formatDateTime(j.startedAt)}
                    </TD>
                    <TD label="Peças" className="tabular text-right">
                      {j.status === 'done' ? (
                        formatNumber(j.producedPieces, 0)
                      ) : j.status === 'printing' ? (
                        <span className="text-muted-foreground">
                          {formatNumber(j.project.physicalPieces, 0)} previstas
                        </span>
                      ) : (
                        '—'
                      )}
                    </TD>
                    <TD label="Estoque">
                      {j.stockPostedAt ? (
                        <span className="inline-flex items-center gap-1 text-sm text-success">
                          <CheckCircle2 className="size-4" /> +{formatNumber(j.stockUnits, 0)} un.
                        </span>
                      ) : j.status === 'done' ? (
                        <Button size="sm" onClick={() => setPosting(j)}>
                          <PackagePlus /> Lançar
                        </Button>
                      ) : j.status === 'printing' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditing({ job: j, finishing: true })}
                        >
                          <CheckCircle2 /> Concluir
                        </Button>
                      ) : (
                        '—'
                      )}
                    </TD>
                    <TD className="text-right">
                      <RowActions
                        actions={[
                          {
                            label: 'Editar',
                            icon: Pencil,
                            hidden: !!j.stockPostedAt,
                            onSelect: () => setEditing({ job: j }),
                          },
                          {
                            label: 'Estornar do estoque',
                            icon: Undo2,
                            hidden: !j.stockPostedAt,
                            onSelect: async () => {
                              if (
                                await confirm({
                                  title: 'Estornar o lançamento?',
                                  description: `${j.stockUnits} un. saem do estoque de "${j.product?.name ?? 'produto'}" e dos anúncios vinculados. Depois você pode corrigir a impressão.`,
                                  confirmLabel: 'Estornar',
                                })
                              )
                                reverse.mutate(j.id);
                            },
                          },
                          {
                            label: 'Excluir',
                            icon: Trash2,
                            destructive: true,
                            separatorBefore: true,
                            hidden: !!j.stockPostedAt,
                            onSelect: async () => {
                              if (
                                await confirm({
                                  title: 'Excluir esta impressão?',
                                  description: 'O estoque não muda.',
                                  confirmLabel: 'Excluir',
                                  destructive: true,
                                })
                              )
                                del.mutate(j.id);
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
      <Dialog open={!!editing} onOpenChange={(o) => !o && close()}>
        <DialogContent className="max-w-lg">
          {editing && (
            <PrintJobLoader
              editing={editing}
              onDone={(job, post) => {
                close();
                if (post) setPosting(job);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={!!posting} onOpenChange={(o) => !o && setPosting(null)}>
        <DialogContent className="max-w-md">
          {posting && <PostStockForm job={posting} onDone={() => setPosting(null)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── New / edit / finish ─────────────────────────────────────────────────────

type In = z.input<typeof printJobSchema>;
type Out = z.output<typeof printJobSchema>;
type FormProps = { editing: Editing; onDone: (job: PrintJob, post: boolean) => void };

/** Waits for the project that came in the address, so its pieces fill the form. */
function PrintJobLoader(props: FormProps) {
  const { data, isLoading } = useDetail<Project>('projects', props.editing.projectId);
  if (isLoading)
    return (
      <>
        <DialogTitle className="sr-only">Carregando</DialogTitle>
        <LoadingRows rows={4} />
      </>
    );
  return <PrintJobForm {...props} preset={data} />;
}

/** ISO instant → value of a datetime-local input, in the browser's time zone. */
function toLocalInput(iso: string | null): string {
  const d = iso ? new Date(iso) : new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function PrintJobForm({
  editing: { job, finishing },
  preset,
  onDone,
}: FormProps & { preset: Project | undefined }) {
  const qc = useQueryClient();
  const printers = usePrinterOptions();
  const projects = useList<Project>('projects', {
    pageSize: 100,
    sort: 'projectDate',
    order: 'desc',
  });
  const available = (projects.data?.data ?? []).filter((p) => p.status !== 'cancelled');
  // The project of the print may be out of the first 100 or cancelled.
  const extra = job
    ? { id: job.projectId, name: job.project.name, physicalPieces: job.project.physicalPieces }
    : preset;
  const options = [
    ...(extra && !available.some((p) => p.id === extra.id) ? [extra] : []),
    ...available,
  ];
  const [startedAt, setStartedAt] = useState(() => toLocalInput(job?.startedAt ?? null));
  const form = useForm<In, unknown, Out>({
    resolver: zodResolver(printJobSchema),
    defaultValues: {
      projectId: job?.projectId ?? preset?.id ?? '',
      printerId: job?.printerId ?? preset?.lines?.prints[0]?.printerId ?? '',
      status: finishing ? 'done' : (job?.status ?? 'printing'),
      producedPieces:
        job?.producedPieces ?? job?.project.physicalPieces ?? preset?.physicalPieces ?? '',
      notes: job?.notes ?? '',
    },
  });
  const status = form.watch('status');
  const projectId = form.watch('projectId');
  const project = options.find((p) => p.id === projectId);

  const save = (post: boolean) =>
    form.handleSubmit(async (values) => {
      try {
        const date = new Date(startedAt);
        const body = {
          ...values,
          startedAt: Number.isNaN(date.getTime()) ? null : date.toISOString(),
        };
        const saved = job
          ? await http.put<PrintJob>(`/print-jobs/${job.id}`, body)
          : await http.post<PrintJob>('/print-jobs', body);
        await qc.invalidateQueries({ queryKey: ['print-jobs'] });
        toast.success('Impressão salva.');
        onDone(saved, post);
      } catch (err) {
        handleFormError(form, err);
      }
    });
  const e = form.formState.errors;

  return (
    <form onSubmit={(ev) => void save(false)(ev)} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>
          {finishing ? 'Concluir impressão' : job ? 'Editar impressão' : 'Nova impressão'}
        </DialogTitle>
        {finishing && <DialogDescription>{job?.project.name}</DialogDescription>}
      </DialogHeader>
      {!finishing && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Projeto"
            error={e.projectId?.message}
            required
            className="min-w-0 sm:col-span-2"
          >
            {(p) => (
              <NativeSelect
                {...p}
                {...form.register('projectId', {
                  onChange: (ev: React.ChangeEvent<HTMLSelectElement>) => {
                    const next = options.find((x) => x.id === ev.target.value);
                    if (next) form.setValue('producedPieces', next.physicalPieces);
                  },
                })}
              >
                <option value="">Selecione…</option>
                {options.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field label="Impressora" error={e.printerId?.message}>
            {(p) => (
              // Remounted when the list arrives, so the saved printer shows as selected.
              <NativeSelect
                key={printers.data ? 'ready' : 'loading'}
                {...p}
                {...form.register('printerId')}
              >
                <option value="">Não informada</option>
                {printers.data?.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field label="Início" error={e.startedAt?.message}>
            {(p) => (
              <Input
                {...p}
                type="datetime-local"
                value={startedAt}
                onChange={(ev) => setStartedAt(ev.target.value)}
              />
            )}
          </Field>
        </div>
      )}
      <Field label="Status" error={e.status?.message}>
        {(p) => (
          <NativeSelect {...p} {...form.register('status')}>
            {PRINT_JOB_STATUSES.map((s) => (
              <option key={s} value={s}>
                {PRINT_JOB_STATUS[s]?.label}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      {status === 'done' && (
        <Field
          label="Quantas peças resultaram?"
          error={e.producedPieces?.message}
          hint={
            project
              ? `Conte só as peças boas. O projeto prevê ${project.physicalPieces}.`
              : 'Conte só as peças boas.'
          }
          required
        >
          {(p) => (
            <Input
              {...p}
              type="number"
              min={1}
              inputMode="numeric"
              {...form.register('producedPieces')}
            />
          )}
        </Field>
      )}
      <Field label="Observações" error={e.notes?.message}>
        {(p) => (
          <Textarea
            {...p}
            rows={2}
            placeholder={status === 'failed' ? 'Ex.: descolou da mesa' : undefined}
            {...form.register('notes')}
          />
        )}
      </Field>
      <DialogFooter>
        <Button
          type="submit"
          variant={status === 'done' ? 'outline' : 'default'}
          disabled={form.formState.isSubmitting}
        >
          Salvar
        </Button>
        {status === 'done' && (
          <Button onClick={() => void save(true)()} disabled={form.formState.isSubmitting}>
            <PackagePlus /> Salvar e lançar no estoque
          </Button>
        )}
      </DialogFooter>
    </form>
  );
}

// ─── Stock ───────────────────────────────────────────────────────────────────

type PostIn = z.input<typeof printJobPostStockSchema>;
type PostOut = z.output<typeof printJobPostStockSchema>;

function PostStockForm({ job, onDone }: { job: PrintJob; onDone: () => void }) {
  const qc = useQueryClient();
  const { product } = job;
  const pieces = job.producedPieces ?? 0;
  const perUnit = product?.piecesPerUnit ?? 1;
  const form = useForm<PostIn, unknown, PostOut>({
    resolver: zodResolver(printJobPostStockSchema),
    defaultValues: { units: Math.floor(pieces / perUnit) },
  });
  const units = Number(form.watch('units')) || 0;
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await http.post(`/print-jobs/${job.id}/stock`, values);
      await Promise.all(INVALIDATE.map((k) => qc.invalidateQueries({ queryKey: [k] })));
      toast.success('Lançado no estoque. Os anúncios vinculados são atualizados em seguida.');
      onDone();
    } catch (err) {
      handleFormError(form, err);
    }
  });
  if (!product)
    return (
      <>
        <DialogHeader>
          <DialogTitle>Projeto sem produto</DialogTitle>
          <DialogDescription>
            Vincule um produto ao projeto &quot;{job.project.name}&quot; para lançar no estoque.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button asChild>
            <Link to={`/projetos/${job.projectId}`}>Abrir projeto</Link>
          </Button>
        </DialogFooter>
      </>
    );
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>Lançar no estoque</DialogTitle>
        <DialogDescription>
          {[product.name, product.sku].filter(Boolean).join(' · ')}
        </DialogDescription>
      </DialogHeader>
      <Field
        label="Unidades para o estoque"
        error={form.formState.errors.units?.message}
        hint={
          perUnit > 1
            ? `${pieces} peças impressas, ${perUnit} por unidade vendida.`
            : `${pieces} ${pieces === 1 ? 'peça impressa' : 'peças impressas'}.`
        }
      >
        {(p) => (
          <Input
            {...p}
            type="number"
            min={1}
            inputMode="numeric"
            {...form.register('units')}
            autoFocus
          />
        )}
      </Field>
      <p className="rounded-md bg-muted px-3 py-2 text-sm">
        Estoque: {formatNumber(product.stockQuantity, 0)} →{' '}
        <strong>{formatNumber(product.stockQuantity + units, 0)}</strong>. Os anúncios do Mercado
        Livre vinculados ao produto recebem a nova quantidade.
      </p>
      <DialogFooter>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          <PackagePlus /> Lançar no estoque
        </Button>
      </DialogFooter>
    </form>
  );
}
