import type {
  ExpenseListQuery,
  ExpenseStatus,
  expenseCategorySchema,
  expenseRecurrenceSchema,
  expenseSchema,
  markExpensePaidSchema,
} from '@filametris/shared';
import { Brackets, IsNull, LessThan, MoreThan, type SelectQueryBuilder } from 'typeorm';
import type { z } from 'zod';
import { env } from '../../config/env.js';
import type { RequestContext } from '../../lib/context.js';
import { addDays, addMonthsClamped, todayInTimeZone } from '../../lib/dates.js';
import { conflict, unprocessable } from '../../lib/errors.js';
import { likeTerm, paginate } from '../../lib/pagination.js';
import { audit, diff } from '../audit/audit.service.js';
import { moveUnusedToTrash, syncExpenseReceipt } from '../files/file-folders.js';
import { getOwnedFile } from '../files/files.service.js';
import { ExpenseCategory } from './expense-category.entity.js';
import { ExpenseRecurrence } from './expense-recurrence.entity.js';
import { Expense } from './expense.entity.js';

type Out<S extends z.ZodType> = z.output<S>;

const today = (ctx: RequestContext) => todayInTimeZone(ctx.auth.timezone);

// ─── Categories ───────────────────────────────────────────────────────────────

export async function listCategories(ctx: RequestContext, includeArchived = false) {
  const all = await ctx.repo(ExpenseCategory).find({
    where: includeArchived ? {} : { archivedAt: IsNull() },
    order: { name: 'ASC' },
  });
  return all
    .filter((c) => !c.parentId)
    .map((c) => ({ ...c, subcategories: all.filter((s) => s.parentId === c.id) }));
}

async function validateParent(ctx: RequestContext, parentId: string | null) {
  if (!parentId) return;
  const parent = await ctx
    .repo(ExpenseCategory)
    .getById(parentId, {}, 'Categoria principal não encontrada.');
  if (parent.parentId) throw unprocessable('Subcategorias não podem ter subcategorias.');
  if (parent.archivedAt) throw unprocessable('A categoria principal está arquivada.');
}

export async function createCategory(
  ctx: RequestContext,
  input: Out<typeof expenseCategorySchema>,
) {
  await validateParent(ctx, input.parentId);
  const repo = ctx.repo(ExpenseCategory);
  return repo.save(repo.create({ name: input.name, parentId: input.parentId }));
}

export async function updateCategory(
  ctx: RequestContext,
  id: string,
  input: Out<typeof expenseCategorySchema>,
) {
  const repo = ctx.repo(ExpenseCategory);
  const category = await repo.getById(id);
  if (input.parentId !== category.parentId) {
    if (input.parentId === id)
      throw unprocessable('Uma categoria não pode ser subcategoria dela mesma.');
    if (input.parentId && (await repo.exists({ parentId: id }))) {
      throw unprocessable('Esta categoria tem subcategorias e não pode virar subcategoria.');
    }
    await validateParent(ctx, input.parentId);
  }
  category.name = input.name;
  category.parentId = input.parentId;
  return repo.save(category);
}

export async function setCategoryArchived(ctx: RequestContext, id: string, archived: boolean) {
  const repo = ctx.repo(ExpenseCategory);
  const category = await repo.getById(id);
  category.archivedAt = archived ? new Date() : null;
  return repo.save(category);
}

async function validateCategories(
  ctx: RequestContext,
  categoryId: string,
  subcategoryId: string | null,
) {
  const repo = ctx.repo(ExpenseCategory);
  const category = await repo.getById(categoryId, {}, 'Categoria não encontrada.');
  if (category.parentId) throw unprocessable('Selecione uma categoria principal.');
  if (subcategoryId) {
    const sub = await repo.getById(subcategoryId, {}, 'Subcategoria não encontrada.');
    if (sub.parentId !== categoryId)
      throw unprocessable('A subcategoria não pertence à categoria selecionada.');
  }
}

// ─── Expenses ────────────────────────────────────────────────────────────────

export function displayStatus(
  e: Pick<Expense, 'status' | 'dueDate'>,
  todayIso: string,
): ExpenseStatus {
  if (e.status === 'pending' && e.dueDate && e.dueDate < todayIso) return 'overdue';
  return e.status;
}

export function serializeExpense(e: Expense, todayIso: string) {
  return {
    ...e,
    displayStatus: displayStatus(e, todayIso),
    category: e.category ? { id: e.category.id, name: e.category.name } : undefined,
    subcategory: e.subcategory ? { id: e.subcategory.id, name: e.subcategory.name } : null,
  };
}

function filteredQuery(
  ctx: RequestContext,
  q: Omit<ExpenseListQuery, 'page' | 'pageSize' | 'sort' | 'order'>,
) {
  const qb = ctx
    .repo(Expense)
    .qb('e')
    .leftJoinAndSelect('e.category', 'category')
    .leftJoinAndSelect('e.subcategory', 'subcategory');
  const t = today(ctx);
  if (q.search) {
    qb.andWhere(
      new Brackets((w) =>
        w
          .where('e.description ILIKE :s', { s: likeTerm(q.search!) })
          .orWhere('e.supplierName ILIKE :s')
          .orWhere('e.notes ILIKE :s'),
      ),
    );
  }
  if (q.categoryId) qb.andWhere('e.categoryId = :categoryId', { categoryId: q.categoryId });
  if (q.subcategoryId)
    qb.andWhere('e.subcategoryId = :subcategoryId', { subcategoryId: q.subcategoryId });
  if (q.supplier) qb.andWhere('e.supplierName ILIKE :supplier', { supplier: likeTerm(q.supplier) });
  if (q.recurrenceId)
    qb.andWhere('e.recurrenceId = :recurrenceId', { recurrenceId: q.recurrenceId });
  if (q.from) qb.andWhere('e.expenseDate >= :from', { from: q.from });
  if (q.to) qb.andWhere('e.expenseDate <= :to', { to: q.to });
  switch (q.status) {
    case 'overdue':
      qb.andWhere(`e.status = 'pending' AND e.dueDate < :today`, { today: t });
      break;
    case 'pending':
      qb.andWhere(`e.status = 'pending' AND (e.dueDate IS NULL OR e.dueDate >= :today)`, {
        today: t,
      });
      break;
    case 'paid':
    case 'cancelled':
      qb.andWhere('e.status = :status', { status: q.status });
      break;
  }
  return qb;
}

async function summarize(qb: SelectQueryBuilder<Expense>, todayIso: string) {
  const row = await qb
    .clone()
    .select([])
    .select(`COALESCE(SUM(e.amount) FILTER (WHERE e.status <> 'cancelled'), 0)`, 'total')
    .addSelect(`COALESCE(SUM(e.amount) FILTER (WHERE e.status = 'paid'), 0)`, 'paid')
    .addSelect(
      `COALESCE(SUM(e.amount) FILTER (WHERE e.status = 'pending' AND (e.due_date IS NULL OR e.due_date >= :today)), 0)`,
      'pending',
    )
    .addSelect(
      `COALESCE(SUM(e.amount) FILTER (WHERE e.status = 'pending' AND e.due_date < :today), 0)`,
      'overdue',
    )
    .addSelect(`COALESCE(SUM(e.amount) FILTER (WHERE e.status = 'cancelled'), 0)`, 'cancelled')
    .addSelect('COUNT(e.id)', 'count')
    .setParameter('today', todayIso)
    .orderBy()
    .skip(undefined)
    .take(undefined)
    .getRawOne<Record<string, string>>();
  return {
    total: row?.total ?? '0',
    paid: row?.paid ?? '0',
    pending: row?.pending ?? '0',
    overdue: row?.overdue ?? '0',
    cancelled: row?.cancelled ?? '0',
    count: Number(row?.count ?? 0),
  };
}

const SORTABLE = {
  description: 'e.description',
  amount: 'e.amount',
  expenseDate: 'e.expenseDate',
  dueDate: 'e.dueDate',
  status: 'e.status',
  supplierName: 'e.supplierName',
  createdAt: 'e.createdAt',
};

export async function listExpenses(ctx: RequestContext, q: ExpenseListQuery) {
  await generateDueRecurrences(ctx);
  const t = today(ctx);
  const qb = filteredQuery(ctx, q);
  const summary = await summarize(qb, t);
  const page = await paginate(qb, q, SORTABLE, { key: 'expenseDate', order: 'desc' }, (items) =>
    items.map((e) => serializeExpense(e, t)),
  );
  return { ...page, summary };
}

export async function exportExpensesCsv(ctx: RequestContext, q: ExpenseListQuery): Promise<string> {
  await generateDueRecurrences(ctx);
  const t = today(ctx);
  const items = await filteredQuery(ctx, q)
    .orderBy('e.expenseDate', 'DESC')
    .addOrderBy('e.id')
    .take(50_000)
    .getMany();
  const labels: Record<string, string> = {
    pending: 'Pendente',
    paid: 'Pago',
    overdue: 'Vencido',
    cancelled: 'Cancelado',
  };
  const methods: Record<string, string> = {
    pix: 'Pix',
    cash: 'Dinheiro',
    credit_card: 'Cartão de crédito',
    debit_card: 'Cartão de débito',
    bank_slip: 'Boleto',
    bank_transfer: 'Transferência',
    other: 'Outro',
  };
  const fmtDate = (d: string | null) => (d ? d.split('-').reverse().join('/') : '');
  const cell = (v: string) =>
    /[";\n\r]/.test(v) || /^[=+\-@\t]/.test(v)
      ? `"${v.replace(/^([=+\-@\t])/, "'$1").replace(/"/g, '""')}"`
      : v;
  const header = [
    'Descrição',
    'Categoria',
    'Subcategoria',
    'Fornecedor',
    'Valor (R$)',
    'Data da despesa',
    'Vencimento',
    'Pagamento',
    'Status',
    'Forma de pagamento',
    'Observações',
  ];
  const lines = items.map((e) =>
    [
      e.description,
      e.category?.name ?? '',
      e.subcategory?.name ?? '',
      e.supplierName ?? '',
      e.amount.replace('.', ','),
      fmtDate(e.expenseDate),
      fmtDate(e.dueDate),
      fmtDate(e.paidAt),
      labels[displayStatus(e, t)] ?? e.status,
      e.paymentMethod ? (methods[e.paymentMethod] ?? e.paymentMethod) : '',
      e.notes ?? '',
    ]
      .map((v) => cell(String(v)))
      .join(';'),
  );
  return `\uFEFF${[header.join(';'), ...lines].join('\r\n')}\r\n`;
}

export async function getExpense(ctx: RequestContext, id: string) {
  const e = await ctx
    .repo(Expense)
    .getById(id, { relations: { category: true, subcategory: true, receiptFile: true } });
  return serializeExpense(e, today(ctx));
}

async function validateExpenseRefs(ctx: RequestContext, input: Out<typeof expenseSchema>) {
  await validateCategories(ctx, input.categoryId, input.subcategoryId);
  if (input.receiptFileId) await getOwnedFile(ctx, input.receiptFileId, 'receipt');
}

export async function createExpense(ctx: RequestContext, input: Out<typeof expenseSchema>) {
  const created = await ctx.transaction(async (tx) => {
    await validateExpenseRefs(tx, input);
    const repo = tx.repo(Expense);
    const saved = await repo.save(
      repo.create({ ...input, paidAt: input.status === 'paid' ? input.paidAt : null }),
    );
    await audit(tx, 'expense', saved.id, 'create', { ...input });
    return getExpense(tx, saved.id);
  });
  if (input.receiptFileId) await syncExpenseReceipt(ctx, created.id);
  return created;
}

export async function updateExpense(
  ctx: RequestContext,
  id: string,
  input: Out<typeof expenseSchema>,
) {
  let previousReceipt: string | null = null;
  const updated = await ctx.transaction(async (tx) => {
    const repo = tx.repo(Expense);
    const expense = await repo.getById(id);
    await validateExpenseRefs(tx, input);
    previousReceipt = expense.receiptFileId;
    const before = { ...expense };
    Object.assign(expense, input, { paidAt: input.status === 'paid' ? input.paidAt : null });
    await repo.save(expense);
    await audit(tx, 'expense', id, 'update', diff(before, { ...input }));
    return getExpense(tx, id);
  });
  await syncExpenseReceipt(ctx, id);
  if (previousReceipt !== input.receiptFileId) await moveUnusedToTrash(ctx, [previousReceipt]);
  return updated;
}

export async function markPaid(
  ctx: RequestContext,
  id: string,
  input: Out<typeof markExpensePaidSchema>,
) {
  return ctx.transaction(async (tx) => {
    const repo = tx.repo(Expense);
    const expense = await repo.getById(id);
    if (expense.status === 'cancelled')
      throw unprocessable('Despesa cancelada não pode ser paga. Reabra-a antes.');
    expense.status = 'paid';
    expense.paidAt = input.paidAt;
    if (input.paymentMethod) expense.paymentMethod = input.paymentMethod;
    await repo.save(expense);
    await audit(tx, 'expense', id, 'status', { status: 'paid', paidAt: input.paidAt });
    return getExpense(tx, id);
  });
}

export async function setStatus(ctx: RequestContext, id: string, status: 'pending' | 'cancelled') {
  return ctx.transaction(async (tx) => {
    const repo = tx.repo(Expense);
    const expense = await repo.getById(id);
    expense.status = status;
    expense.paidAt = null;
    await repo.save(expense);
    await audit(tx, 'expense', id, 'status', { status });
    return getExpense(tx, id);
  });
}

export async function deleteExpense(ctx: RequestContext, id: string) {
  await ctx.transaction(async (tx) => {
    const repo = tx.repo(Expense);
    const expense = await repo.getById(id);
    if (expense.status === 'paid')
      throw conflict('Despesa paga não pode ser excluída. Cancele-a para manter o histórico.');
    await repo.softRemove(expense);
    await audit(tx, 'expense', id, 'delete', {
      description: expense.description,
      amount: expense.amount,
    });
  });
}

// ─── Recurrences ─────────────────────────────────────────────────────────────

/** Occurrence dates of a recurrence from `from` (exclusive) up to `until` (inclusive). */
export function occurrenceDates(
  r: Pick<ExpenseRecurrence, 'frequency' | 'interval' | 'startDate' | 'endDate'>,
  after: string | null,
  until: string,
): string[] {
  const dates: string[] = [];
  const limit = r.endDate && r.endDate < until ? r.endDate : until;
  const anchorDay = Number(r.startDate.slice(8, 10));
  for (let i = 0; i < 2000; i++) {
    let date: string;
    if (r.frequency === 'weekly') date = addDays(r.startDate, 7 * r.interval * i);
    else if (r.frequency === 'monthly')
      date = addMonthsClamped(r.startDate, r.interval * i, anchorDay);
    else date = addMonthsClamped(r.startDate, 12 * r.interval * i, anchorDay);
    if (date > limit) break;
    if (!after || date > after) dates.push(date);
  }
  return dates;
}

async function generateFor(ctx: RequestContext, r: ExpenseRecurrence, horizon: string) {
  if (!r.isActive) return;
  const dates = occurrenceDates(r, r.generatedUntil, horizon);
  if (dates.length > 0) {
    await ctx.manager
      .createQueryBuilder()
      .insert()
      .into(Expense)
      .values(
        dates.map((d) => ({
          organizationId: ctx.organizationId,
          description: r.description,
          categoryId: r.categoryId,
          subcategoryId: r.subcategoryId,
          supplierName: r.supplierName,
          amount: r.amount,
          expenseDate: d,
          dueDate: d,
          status: 'pending' as const,
          paymentMethod: r.paymentMethod,
          notes: r.notes,
          recurrenceId: r.id,
        })),
      )
      .orIgnore()
      .execute();
  }
  r.generatedUntil = horizon;
  await ctx.manager.getRepository(ExpenseRecurrence).update(r.id, { generatedUntil: horizon });
}

/** Lazily materializes occurrences up to RECURRENCE_HORIZON_DAYS ahead. Idempotent. */
export async function generateDueRecurrences(ctx: RequestContext) {
  const horizon = addDays(today(ctx), env.RECURRENCE_HORIZON_DAYS);
  const pending = await ctx.repo(ExpenseRecurrence).find({
    where: [
      { isActive: true, generatedUntil: IsNull() },
      { isActive: true, generatedUntil: LessThan(horizon) },
    ],
  });
  for (const r of pending) await generateFor(ctx, r, horizon);
}

export function listRecurrences(ctx: RequestContext) {
  return ctx.repo(ExpenseRecurrence).find({
    relations: { category: true, subcategory: true },
    order: { isActive: 'DESC', description: 'ASC' },
  });
}

export async function createRecurrence(
  ctx: RequestContext,
  input: Out<typeof expenseRecurrenceSchema>,
) {
  return ctx.transaction(async (tx) => {
    await validateCategories(tx, input.categoryId, input.subcategoryId);
    const repo = tx.repo(ExpenseRecurrence);
    const saved = await repo.save(repo.create({ ...input, generatedUntil: null }));
    await generateFor(tx, saved, addDays(today(tx), env.RECURRENCE_HORIZON_DAYS));
    await audit(tx, 'expense_recurrence', saved.id, 'create', { ...input });
    return saved;
  });
}

/**
 * Changing a rule affects only future, unpaid occurrences: those after today are removed and
 * generated again with the new data. Past and paid occurrences are kept as they are.
 */
export async function updateRecurrence(
  ctx: RequestContext,
  id: string,
  input: Out<typeof expenseRecurrenceSchema>,
) {
  return ctx.transaction(async (tx) => {
    await validateCategories(tx, input.categoryId, input.subcategoryId);
    const repo = tx.repo(ExpenseRecurrence);
    const r = await repo.getById(id);
    const t = today(tx);
    await removeFutureOccurrences(tx, id, t);
    const before = { ...r };
    Object.assign(r, input);
    r.generatedUntil = t;
    await repo.save(r);
    await generateFor(tx, r, addDays(t, env.RECURRENCE_HORIZON_DAYS));
    await audit(tx, 'expense_recurrence', id, 'update', diff(before, { ...input }));
    return r;
  });
}

async function removeFutureOccurrences(
  ctx: RequestContext,
  recurrenceId: string,
  todayIso: string,
) {
  const future = await ctx.repo(Expense).find({
    where: { recurrenceId, status: 'pending', expenseDate: MoreThan(todayIso) },
  });
  // Hard delete is fine here: they were generated automatically and never paid.
  if (future.length) await ctx.manager.getRepository(Expense).delete(future.map((e) => e.id));
}

export async function deleteRecurrence(ctx: RequestContext, id: string) {
  await ctx.transaction(async (tx) => {
    const repo = tx.repo(ExpenseRecurrence);
    const r = await repo.getById(id);
    await removeFutureOccurrences(tx, id, today(tx));
    const hasHistory = await tx.repo(Expense).exists({ recurrenceId: id });
    if (hasHistory) {
      r.isActive = false;
      await repo.save(r);
    } else {
      await repo.remove(r);
    }
    await audit(tx, 'expense_recurrence', id, 'delete', null);
  });
}
