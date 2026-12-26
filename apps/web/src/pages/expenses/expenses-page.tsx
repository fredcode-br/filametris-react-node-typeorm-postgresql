import { zodResolver } from '@hookform/resolvers/zod';
import {
  EXPENSE_DISPLAY_STATUSES,
  PAYMENT_METHODS,
  RECURRENCE_FREQUENCIES,
  expenseRecurrenceSchema,
  expenseSchema,
  markExpensePaidSchema,
} from '@filametris/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  CheckCircle2,
  Download,
  Pencil,
  Plus,
  Repeat,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import type { z } from 'zod';
import { CategoryFields } from '@/components/category-select';
import { useConfirm } from '@/components/confirm';
import { FileLink, UploadButton } from '@/components/files';
import { Field, handleFormError } from '@/components/form';
import { Pagination, SearchInput } from '@/components/list-controls';
import { EmptyState, ErrorState, LoadingRows, PageHeader, StatusBadge } from '@/components/page';
import { RowActions } from '@/components/row-actions';
import { Badge } from '@/components/ui/badge';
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
import { Checkbox, Input, NativeSelect, Textarea } from '@/components/ui/input';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/misc';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { downloadFile, errorMessage, http } from '@/lib/api';
import { formatDate, formatMoney, monthRange, toMoneyInput, todayIso } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { EXPENSE_STATUS, PAYMENT_METHOD_LABELS, RECURRENCE_LABELS } from '@/lib/labels';
import { useAction, useExpenseCategories } from '@/lib/queries';
import type { Category, Expense, ExpenseRecurrence, ExpenseSummary, Paginated } from '@/lib/types';
import { cn } from '@/lib/utils';

const INVALIDATE = ['expenses', 'expense-recurrences', 'dashboard'];

export default function ExpensesPage() {
  const [tab, setTab] = useState('list');
  const [editing, setEditing] = useState<Expense | 'new' | null>(null);
  const [editingRec, setEditingRec] = useState<ExpenseRecurrence | 'new' | null>(null);
  return (
    <>
      <PageHeader
        title="Despesas"
        description="Contas do negócio: luz, aluguel, assinaturas, compras e tudo o que sai do caixa."
        actions={
          <>
            <Button variant="outline" onClick={() => setEditingRec('new')}>
              <Repeat /> Nova recorrente
            </Button>
            <Button onClick={() => setEditing('new')}>
              <Plus /> Nova despesa
            </Button>
          </>
        }
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="list">Lançamentos</TabsTrigger>
          <TabsTrigger value="recurring">Recorrentes</TabsTrigger>
        </TabsList>
        <TabsContent value="list">
          <ExpenseList onEdit={setEditing} />
        </TabsContent>
        <TabsContent value="recurring">
          <RecurrenceList onEdit={setEditingRec} />
        </TabsContent>
      </Tabs>
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl">
          {editing && (
            <ExpenseForm
              key={editing === 'new' ? 'new' : editing.id}
              expense={editing === 'new' ? null : editing}
              onDone={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={!!editingRec} onOpenChange={(o) => !o && setEditingRec(null)}>
        <DialogContent className="max-w-2xl">
          {editingRec && (
            <RecurrenceForm
              key={editingRec === 'new' ? 'new' : editingRec.id}
              recurrence={editingRec === 'new' ? null : editingRec}
              onDone={() => {
                setEditingRec(null);
                setTab('recurring');
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── List ────────────────────────────────────────────────────────────────────

function SummaryCard({
  label,
  value,
  tone,
  active,
  onClick,
}: {
  label: string;
  value: string;
  tone?: string;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:bg-accent/50',
        active && 'ring-2 ring-primary',
      )}
    >
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn('tabular mt-1 text-lg font-semibold', tone)}>{formatMoney(value)}</p>
    </button>
  );
}

function ExpenseList({ onEdit }: { onEdit: (e: Expense) => void }) {
  const [params, setParams] = useSearchParams();
  const month = monthRange();
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search);
  const filters = {
    status: params.get('status') ?? '',
    categoryId: params.get('categoria') ?? '',
    from: params.get('de') ?? month.from,
    to: params.get('ate') ?? month.to,
    page: Number(params.get('pagina') ?? 1),
  };
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('pagina' in patch)) next.delete('pagina');
    setParams(next, { replace: true });
  };
  const query = {
    status: filters.status || undefined,
    categoryId: filters.categoryId || undefined,
    from: filters.from,
    to: filters.to,
    search: debounced || undefined,
    page: filters.page,
    pageSize: 20,
    sort: 'expenseDate',
    order: 'desc',
  };
  const categories = useExpenseCategories();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['expenses', 'list', query],
    queryFn: () =>
      http.get<Paginated<Expense> & { summary: ExpenseSummary }>(
        '/expenses',
        query as Record<string, string | number | undefined>,
      ),
    placeholderData: (prev) => prev,
  });
  const confirm = useConfirm();
  const [paying, setPaying] = useState<Expense | null>(null);
  const cancel = useAction((id: string) => http.post(`/expenses/${id}/cancel`), {
    invalidate: INVALIDATE,
    success: 'Despesa cancelada.',
  });
  const reopen = useAction((id: string) => http.post(`/expenses/${id}/reopen`), {
    invalidate: INVALIDATE,
    success: 'Despesa reaberta.',
  });
  const del = useAction((id: string) => http.delete(`/expenses/${id}`), {
    invalidate: INVALIDATE,
    success: 'Despesa excluída.',
  });

  const exportCsv = async () => {
    try {
      const { page: _p, pageSize: _s, ...rest } = query;
      await downloadFile(
        '/expenses/export.csv',
        rest,
        `despesas-${filters.from}-a-${filters.to}.csv`,
      );
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const s = data?.summary;
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SummaryCard
          label="Total no período"
          value={s?.total ?? '0'}
          active={!filters.status}
          onClick={() => set({ status: '' })}
        />
        <SummaryCard
          label="Pago"
          value={s?.paid ?? '0'}
          tone="text-success"
          active={filters.status === 'paid'}
          onClick={() => set({ status: 'paid' })}
        />
        <SummaryCard
          label="A pagar"
          value={s?.pending ?? '0'}
          tone="text-warning"
          active={filters.status === 'pending'}
          onClick={() => set({ status: 'pending' })}
        />
        <SummaryCard
          label="Vencido"
          value={s?.overdue ?? '0'}
          tone="text-destructive"
          active={filters.status === 'overdue'}
          onClick={() => set({ status: 'overdue' })}
        />
      </div>
      <Card>
        <CardContent className="grid gap-3 pt-5">
          <div className="flex flex-wrap items-end gap-2">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Buscar descrição ou fornecedor"
            />
            <NativeSelect
              className="w-full sm:w-auto sm:max-w-60"
              value={filters.status}
              onChange={(e) => set({ status: e.target.value })}
              aria-label="Status"
            >
              <option value="">Todos os status</option>
              {EXPENSE_DISPLAY_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {EXPENSE_STATUS[st]?.label}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              className="w-full sm:w-auto sm:max-w-60"
              value={filters.categoryId}
              onChange={(e) => set({ categoria: e.target.value })}
              aria-label="Categoria"
            >
              <option value="">Todas as categorias</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
            <div className="flex w-full items-center gap-1 sm:w-auto">
              <Input
                type="date"
                className="min-w-0 flex-1 px-2 max-sm:[&::-webkit-calendar-picker-indicator]:hidden sm:w-36 sm:flex-none sm:px-3"
                value={filters.from}
                onChange={(e) => set({ de: e.target.value })}
                aria-label="De"
              />
              <span className="text-muted-foreground">a</span>
              <Input
                type="date"
                className="min-w-0 flex-1 px-2 max-sm:[&::-webkit-calendar-picker-indicator]:hidden sm:w-36 sm:flex-none sm:px-3"
                value={filters.to}
                onChange={(e) => set({ ate: e.target.value })}
                aria-label="Até"
              />
            </div>
            <Button variant="outline" onClick={() => void exportCsv()} className="sm:ml-auto">
              <Download /> CSV
            </Button>
          </div>
          {error ? (
            <ErrorState error={error} onRetry={() => void refetch()} />
          ) : isLoading ? (
            <LoadingRows />
          ) : !data?.data.length ? (
            <EmptyState
              title="Nenhuma despesa no período"
              description="Ajuste os filtros ou cadastre uma nova despesa."
            />
          ) : (
            <Table stack>
              <THead>
                <TR>
                  <TH>Descrição</TH>
                  <TH>Categoria</TH>
                  <TH>Data</TH>
                  <TH>Vencimento</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Valor</TH>
                  <TH />
                </TR>
              </THead>
              <TBody>
                {data.data.map((e) => (
                  <TR key={e.id}>
                    <TD className="min-w-40">
                      {/* Long descriptions wrap (up to 2 lines) instead of covering the next column. */}
                      <div className="max-w-md">
                        <button
                          className="line-clamp-2 text-left font-medium break-words hover:underline"
                          title={e.description}
                          onClick={() => onEdit(e)}
                        >
                          {e.description}
                        </button>
                        <div className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                          {e.recurrenceId && (
                            <Repeat className="size-3 shrink-0" aria-label="Recorrente" />
                          )}
                          <span className="truncate">{e.supplierName}</span>
                        </div>
                      </div>
                    </TD>
                    <TD label="Categoria" className="text-muted-foreground">
                      {e.category?.name}
                      {e.subcategory && <span className="text-xs"> / {e.subcategory.name}</span>}
                    </TD>
                    <TD label="Data" className="tabular">
                      {formatDate(e.expenseDate)}
                    </TD>
                    <TD label="Vencimento" className="tabular">
                      {formatDate(e.dueDate)}
                    </TD>
                    <TD label="Status">
                      <StatusBadge map={EXPENSE_STATUS} value={e.displayStatus} />
                    </TD>
                    <TD label="Valor" className="tabular text-right font-medium">
                      {formatMoney(e.amount)}
                    </TD>
                    <TD className="text-right">
                      <RowActions
                        actions={[
                          {
                            label: 'Marcar como paga',
                            icon: CheckCircle2,
                            hidden: e.status !== 'pending',
                            onSelect: () => setPaying(e),
                          },
                          { label: 'Editar', icon: Pencil, onSelect: () => onEdit(e) },
                          {
                            label: 'Reabrir',
                            icon: RotateCcw,
                            hidden: e.status === 'pending',
                            onSelect: () => reopen.mutate(e.id),
                          },
                          {
                            label: 'Cancelar',
                            icon: Ban,
                            hidden: e.status === 'cancelled',
                            onSelect: async () => {
                              if (
                                await confirm({
                                  title: 'Cancelar esta despesa?',
                                  description: 'Ela continua no histórico, fora dos totais.',
                                  confirmLabel: 'Cancelar despesa',
                                })
                              )
                                cancel.mutate(e.id);
                            },
                          },
                          {
                            label: 'Excluir',
                            icon: Trash2,
                            destructive: true,
                            separatorBefore: true,
                            hidden: e.status === 'paid',
                            onSelect: async () => {
                              if (
                                await confirm({
                                  title: `Excluir "${e.description}"?`,
                                  confirmLabel: 'Excluir',
                                  destructive: true,
                                })
                              )
                                del.mutate(e.id);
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
          <Pagination meta={data?.meta} onPage={(p) => set({ pagina: String(p) })} />
        </CardContent>
      </Card>
      <Dialog open={!!paying} onOpenChange={(o) => !o && setPaying(null)}>
        <DialogContent className="max-w-sm">
          {paying && <PayForm expense={paying} onDone={() => setPaying(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PayForm({ expense, onDone }: { expense: Expense; onDone: () => void }) {
  const qc = useQueryClient();
  const form = useForm<
    z.input<typeof markExpensePaidSchema>,
    unknown,
    z.output<typeof markExpensePaidSchema>
  >({
    resolver: zodResolver(markExpensePaidSchema),
    defaultValues: { paidAt: todayIso(), paymentMethod: (expense.paymentMethod as never) ?? '' },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await http.post(`/expenses/${expense.id}/pay`, values);
      await Promise.all(INVALIDATE.map((k) => qc.invalidateQueries({ queryKey: [k] })));
      toast.success('Despesa marcada como paga.');
      onDone();
    } catch (err) {
      handleFormError(form, err);
    }
  });
  const e = form.formState.errors;
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>Marcar como paga</DialogTitle>
        <DialogDescription>
          {expense.description} · {formatMoney(expense.amount)}
        </DialogDescription>
      </DialogHeader>
      <Field label="Data do pagamento" error={e.paidAt?.message} required>
        {(p) => <Input {...p} type="date" {...form.register('paidAt')} />}
      </Field>
      <Field label="Forma de pagamento" error={e.paymentMethod?.message}>
        {(p) => (
          <NativeSelect {...p} {...form.register('paymentMethod')}>
            <option value="">—</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {PAYMENT_METHOD_LABELS[m]}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <DialogFooter>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          Confirmar pagamento
        </Button>
      </DialogFooter>
    </form>
  );
}

type ExpenseIn = z.input<typeof expenseSchema>;
type ExpenseOut = z.output<typeof expenseSchema>;

function ExpenseForm({ expense, onDone }: { expense: Expense | null; onDone: () => void }) {
  const qc = useQueryClient();
  const categories = useExpenseCategories();
  const [receipt, setReceipt] = useState<{ id: string; name: string } | null>(
    expense?.receiptFileId ? { id: expense.receiptFileId, name: 'Comprovante' } : null,
  );
  const form = useForm<ExpenseIn, unknown, ExpenseOut>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      description: expense?.description ?? '',
      categoryId: expense?.categoryId ?? '',
      subcategoryId: expense?.subcategoryId ?? '',
      supplierName: expense?.supplierName ?? '',
      amount: toMoneyInput(expense?.amount),
      paymentMethod: (expense?.paymentMethod as never) ?? '',
      notes: expense?.notes ?? '',
      expenseDate: expense?.expenseDate ?? todayIso(),
      dueDate: expense?.dueDate ?? '',
      paidAt: expense?.paidAt ?? '',
      status: expense?.status ?? 'pending',
      receiptFileId: expense?.receiptFileId ?? '',
    },
  });
  const status = form.watch('status');
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const body = { ...values, receiptFileId: receipt?.id ?? null };
      if (expense) await http.put(`/expenses/${expense.id}`, body);
      else await http.post('/expenses', body);
      await Promise.all(INVALIDATE.map((k) => qc.invalidateQueries({ queryKey: [k] })));
      toast.success(expense ? 'Despesa atualizada.' : 'Despesa cadastrada.');
      onDone();
    } catch (err) {
      handleFormError(form, err);
    }
  });
  const e = form.formState.errors;
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>{expense ? 'Editar despesa' : 'Nova despesa'}</DialogTitle>
        {expense?.recurrenceId && (
          <DialogDescription>
            Gerada por uma despesa recorrente. Alterações valem só para este lançamento.
          </DialogDescription>
        )}
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Descrição" error={e.description?.message} required className="sm:col-span-2">
          {(p) => <Input {...p} {...form.register('description')} />}
        </Field>
        <CategoryFields form={form} categories={categories.data ?? []} requiredCategory />
        <Field label="Valor (R$)" error={e.amount?.message} required>
          {(p) => (
            <Input {...p} inputMode="decimal" placeholder="0,00" {...form.register('amount')} />
          )}
        </Field>
        <Field label="Fornecedor" error={e.supplierName?.message}>
          {(p) => <Input {...p} {...form.register('supplierName')} />}
        </Field>
        <Field label="Data da despesa" error={e.expenseDate?.message} required>
          {(p) => <Input {...p} type="date" {...form.register('expenseDate')} />}
        </Field>
        <Field
          label="Vencimento"
          error={e.dueDate?.message}
          hint="Sem vencimento, vale a data da despesa."
        >
          {(p) => <Input {...p} type="date" {...form.register('dueDate')} />}
        </Field>
        <Field label="Status" error={e.status?.message}>
          {(p) => (
            <NativeSelect {...p} {...form.register('status')}>
              <option value="pending">Pendente</option>
              <option value="paid">Pago</option>
              <option value="cancelled">Cancelado</option>
            </NativeSelect>
          )}
        </Field>
        {status === 'paid' ? (
          <Field label="Data do pagamento" error={e.paidAt?.message} required>
            {(p) => <Input {...p} type="date" {...form.register('paidAt')} />}
          </Field>
        ) : (
          <div className="max-sm:hidden" />
        )}
        <Field label="Forma de pagamento" error={e.paymentMethod?.message}>
          {(p) => (
            <NativeSelect {...p} {...form.register('paymentMethod')}>
              <option value="">—</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABELS[m]}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <div className="grid gap-1.5">
          <span className="text-sm font-medium">Comprovante</span>
          {receipt ? (
            <div className="flex items-center gap-2">
              <FileLink id={receipt.id} name={receipt.name} />
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setReceipt(null)}
                aria-label="Remover comprovante"
              >
                <X />
              </Button>
            </div>
          ) : (
            <div>
              <UploadButton
                purpose="receipt"
                label="Anexar (PDF ou imagem)"
                onUploaded={(f) => setReceipt({ id: f.id, name: f.originalName })}
              />
            </div>
          )}
        </div>
        <Field label="Observações" error={e.notes?.message} className="sm:col-span-2">
          {(p) => <Textarea {...p} rows={2} {...form.register('notes')} />}
        </Field>
      </div>
      <DialogFooter>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}

// ─── Recurrences ─────────────────────────────────────────────────────────────

function RecurrenceList({ onEdit }: { onEdit: (r: ExpenseRecurrence) => void }) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['expense-recurrences'],
    queryFn: async () =>
      (await http.get<{ data: ExpenseRecurrence[] }>('/expense-recurrences')).data,
  });
  const confirm = useConfirm();
  const end = useAction((id: string) => http.delete(`/expense-recurrences/${id}`), {
    invalidate: INVALIDATE,
    success: 'Recorrência encerrada.',
  });
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (isLoading) return <LoadingRows />;
  if (!data?.length)
    return (
      <EmptyState
        icon={Repeat}
        title="Nenhuma despesa recorrente"
        description="Cadastre contas fixas (aluguel, internet, assinaturas) e os lançamentos futuros são gerados automaticamente."
      />
    );
  return (
    <Card>
      <Table stack>
        <THead>
          <TR>
            <TH>Descrição</TH>
            <TH>Categoria</TH>
            <TH>Frequência</TH>
            <TH>Período</TH>
            <TH className="text-right">Valor</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {data.map((r) => (
            <TR key={r.id}>
              <TD className="font-medium">
                {r.description} {!r.isActive && <Badge variant="outline">Encerrada</Badge>}
              </TD>
              <TD label="Categoria" className="text-muted-foreground">
                {r.category?.name}
              </TD>
              <TD label="Frequência">
                {r.interval > 1 ? `A cada ${r.interval} · ` : ''}
                {RECURRENCE_LABELS[r.frequency]}
              </TD>
              <TD label="Período" className="tabular text-sm">
                {formatDate(r.startDate)} {r.endDate ? `a ${formatDate(r.endDate)}` : 'em diante'}
              </TD>
              <TD label="Valor" className="tabular text-right font-medium">
                {formatMoney(r.amount)}
              </TD>
              <TD className="text-right">
                <RowActions
                  actions={[
                    { label: 'Editar', icon: Pencil, onSelect: () => onEdit(r) },
                    {
                      label: 'Encerrar',
                      icon: Trash2,
                      destructive: true,
                      hidden: !r.isActive,
                      onSelect: async () => {
                        if (
                          await confirm({
                            title: `Encerrar "${r.description}"?`,
                            description:
                              'Lançamentos futuros não pagos são removidos. O histórico permanece.',
                            confirmLabel: 'Encerrar',
                            destructive: true,
                          })
                        )
                          end.mutate(r.id);
                      },
                    },
                  ]}
                />
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}

type RecIn = z.input<typeof expenseRecurrenceSchema>;
type RecOut = z.output<typeof expenseRecurrenceSchema>;

function RecurrenceForm({
  recurrence,
  onDone,
}: {
  recurrence: ExpenseRecurrence | null;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const categories = useExpenseCategories();
  const form = useForm<RecIn, unknown, RecOut>({
    resolver: zodResolver(expenseRecurrenceSchema),
    defaultValues: {
      description: recurrence?.description ?? '',
      categoryId: recurrence?.categoryId ?? '',
      subcategoryId: recurrence?.subcategoryId ?? '',
      supplierName: recurrence?.supplierName ?? '',
      amount: toMoneyInput(recurrence?.amount),
      paymentMethod: (recurrence?.paymentMethod as never) ?? '',
      notes: recurrence?.notes ?? '',
      frequency: recurrence?.frequency ?? 'monthly',
      interval: recurrence?.interval ?? 1,
      startDate: recurrence?.startDate ?? todayIso(),
      endDate: recurrence?.endDate ?? '',
      isActive: recurrence?.isActive ?? true,
    },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (recurrence) await http.put(`/expense-recurrences/${recurrence.id}`, values);
      else await http.post('/expense-recurrences', values);
      await Promise.all(INVALIDATE.map((k) => qc.invalidateQueries({ queryKey: [k] })));
      toast.success('Despesa recorrente salva. Lançamentos futuros atualizados.');
      onDone();
    } catch (err) {
      handleFormError(form, err);
    }
  });
  const e = form.formState.errors;
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>
          {recurrence ? 'Editar despesa recorrente' : 'Nova despesa recorrente'}
        </DialogTitle>
        <DialogDescription>
          Os lançamentos são gerados para os próximos meses. Alterações afetam só os futuros ainda
          não pagos.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Descrição" error={e.description?.message} required className="sm:col-span-2">
          {(p) => (
            <Input
              {...p}
              placeholder="Ex.: Aluguel, internet, assinatura"
              {...form.register('description')}
            />
          )}
        </Field>
        <CategoryFields
          form={form}
          categories={(categories.data ?? []) as Category[]}
          requiredCategory
        />
        <Field label="Valor (R$)" error={e.amount?.message} required>
          {(p) => <Input {...p} inputMode="decimal" {...form.register('amount')} />}
        </Field>
        <Field label="Fornecedor" error={e.supplierName?.message}>
          {(p) => <Input {...p} {...form.register('supplierName')} />}
        </Field>
        <Field label="Frequência" error={e.frequency?.message}>
          {(p) => (
            <div className="flex gap-2">
              <Input
                {...p}
                type="number"
                min={1}
                max={52}
                className="w-20"
                aria-label="Intervalo"
                {...form.register('interval')}
              />
              <NativeSelect aria-label="Frequência" {...form.register('frequency')}>
                {RECURRENCE_FREQUENCIES.map((f) => (
                  <option key={f} value={f}>
                    {RECURRENCE_LABELS[f]}
                  </option>
                ))}
              </NativeSelect>
            </div>
          )}
        </Field>
        <Field label="Forma de pagamento" error={e.paymentMethod?.message}>
          {(p) => (
            <NativeSelect {...p} {...form.register('paymentMethod')}>
              <option value="">—</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABELS[m]}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Primeiro vencimento" error={e.startDate?.message} required>
          {(p) => <Input {...p} type="date" {...form.register('startDate')} />}
        </Field>
        <Field
          label="Último vencimento"
          error={e.endDate?.message}
          hint="Vazio: sem data para terminar."
        >
          {(p) => <Input {...p} type="date" {...form.register('endDate')} />}
        </Field>
        <Field label="Observações" error={e.notes?.message} className="sm:col-span-2">
          {(p) => <Textarea {...p} rows={2} {...form.register('notes')} />}
        </Field>
        {recurrence && (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox {...form.register('isActive')} /> Recorrência ativa
          </label>
        )}
      </div>
      <DialogFooter>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}
