import {
  D,
  type ProjectDraft,
  type ProjectEvaluation,
  type ReferenceData,
  str,
} from '@filametris/calc-engine';
import type { DashboardQuery } from '@filametris/shared';
import { IsNull, Not } from 'typeorm';
import type { RequestContext } from '../../lib/context.js';
import { addDays, addMonthsClamped, todayInTimeZone } from '../../lib/dates.js';
import { generateDueRecurrences, serializeExpense } from '../expenses/expenses.service.js';
import { Expense } from '../expenses/expense.entity.js';
import { Filament } from '../filaments/filament.entity.js';
import { Printer } from '../printers/printer.entity.js';
import { Product } from '../products/product.entity.js';
import { ProjectCalculation } from '../projects/project-history.entity.js';
import { Project } from '../projects/project.entity.js';

const COST_KEYS = [
  'filament',
  'energy',
  'depreciation',
  'maintenance',
  'failure',
  'labor',
  'supplies',
  'packaging',
  'additional',
] as const;

/**
 * Dashboard. Real financial values (expenses) and estimates (projects) are returned in separate
 * blocks so the screen never mixes them. Project indicators use Calculated and Finalized projects
 * dated in the period, with their last server calculation and primary sale profile.
 */
export async function getDashboard(ctx: RequestContext, q: DashboardQuery) {
  await generateDueRecurrences(ctx);
  const today = todayInTimeZone(ctx.auth.timezone);
  const org = ctx.organizationId;
  const em = ctx.manager;

  const expenseTotals = await em
    .getRepository(Expense)
    .createQueryBuilder('e')
    .where('e.organizationId = :org AND e.expenseDate BETWEEN :from AND :to', {
      org,
      from: q.from,
      to: q.to,
    })
    .select(`COALESCE(SUM(e.amount) FILTER (WHERE e.status <> 'cancelled'), 0)`, 'total')
    .addSelect(`COALESCE(SUM(e.amount) FILTER (WHERE e.status = 'paid'), 0)`, 'paid')
    .addSelect(
      `COALESCE(SUM(e.amount) FILTER (WHERE e.status = 'pending' AND (e.due_date IS NULL OR e.due_date >= :today)), 0)`,
      'pending',
    )
    .addSelect("COUNT(e.id) FILTER (WHERE e.status <> 'cancelled')", 'count')
    .setParameter('today', today)
    .getRawOne<{ total: string; paid: string; pending: string; count: string }>();

  // Overdue is a current situation (as of today), independent of the period.
  const overdue = await em
    .getRepository(Expense)
    .createQueryBuilder('e')
    .where(`e.organizationId = :org AND e.status = 'pending' AND e.dueDate < :today`, {
      org,
      today,
    })
    .select('COALESCE(SUM(e.amount), 0)', 'amount')
    .addSelect('COUNT(e.id)', 'count')
    .getRawOne<{ amount: string; count: string }>();

  const [products, printers, filaments] = await Promise.all([
    ctx.repo(Product).count({ archivedAt: IsNull() }),
    ctx.repo(Printer).count({ status: Not('archived' as const) }),
    ctx.repo(Filament).count({ archivedAt: IsNull() }),
  ]);

  const projectsInPeriod = await ctx
    .repo(Project)
    .qb('p')
    .andWhere('p.projectDate BETWEEN :from AND :to', { from: q.from, to: q.to })
    .andWhere(`p.status <> 'cancelled'`)
    .getCount();

  const calcRows = await em
    .getRepository(ProjectCalculation)
    .createQueryBuilder('c')
    .innerJoin(Project, 'p', 'p.lastCalculationId = c.id')
    .where('c.organizationId = :org', { org })
    .andWhere(`p.status IN ('calculated', 'finalized')`)
    .andWhere('p.projectDate BETWEEN :from AND :to', { from: q.from, to: q.to })
    .select([
      'c.id AS id',
      'p.id AS "projectId"',
      'p.name AS name',
      'p.projectDate AS "projectDate"',
      'p.status AS status',
    ])
    .addSelect([
      'c.totalCost AS "totalCost"',
      'c.primaryPrice AS "primaryPrice"',
      'c.primaryProfit AS "primaryProfit"',
    ])
    .addSelect(['c.results AS results', 'c.inputs AS inputs'])
    .orderBy('p.projectDate', 'DESC')
    .limit(1000)
    .getRawMany<{
      id: string;
      projectId: string;
      name: string;
      projectDate: string;
      status: string;
      totalCost: string;
      primaryPrice: string | null;
      primaryProfit: string | null;
      results: ProjectEvaluation;
      inputs: { draft: ProjectDraft; refs: ReferenceData };
    }>();

  let totalCost = D(0);
  let potentialRevenue = D(0);
  let estimatedProfit = D(0);
  const distribution = Object.fromEntries(COST_KEYS.map((k) => [k, D(0)])) as Record<
    (typeof COST_KEYS)[number],
    ReturnType<typeof D>
  >;
  const filamentUse = new Map<string, { name: string; grams: ReturnType<typeof D> }>();
  for (const row of calcRows) {
    totalCost = totalCost.plus(row.totalCost);
    if (row.primaryPrice) potentialRevenue = potentialRevenue.plus(row.primaryPrice);
    if (row.primaryProfit) estimatedProfit = estimatedProfit.plus(row.primaryProfit);
    const costs = row.results?.cost?.costs;
    if (costs) for (const k of COST_KEYS) distribution[k] = distribution[k].plus(costs[k] ?? '0');
    for (const print of row.inputs?.draft?.prints ?? []) {
      const key = print.filamentId ?? 'manual';
      const name = print.filamentId
        ? (row.inputs.refs?.filaments?.[print.filamentId]?.name ?? 'Filamento')
        : 'Preço manual';
      const grams = D(print.gramsPerCycle).times(print.cycles);
      const current = filamentUse.get(key) ?? { name, grams: D(0) };
      current.grams = current.grams.plus(grams);
      filamentUse.set(key, current);
    }
  }

  // Monthly evolution: 12 months ending at the month of "to".
  const monthStart = `${q.to.slice(0, 7)}-01`;
  const firstMonth = addMonthsClamped(monthStart, -11, 1);
  const monthly = await em
    .getRepository(Expense)
    .createQueryBuilder('e')
    .where(
      `e.organizationId = :org AND e.status <> 'cancelled' AND e.expenseDate >= :first AND e.expenseDate <= :to`,
      {
        org,
        first: firstMonth,
        to: q.to,
      },
    )
    .select(`to_char(e.expense_date, 'YYYY-MM')`, 'month')
    .addSelect(`COALESCE(SUM(e.amount) FILTER (WHERE e.status = 'paid'), 0)`, 'paid')
    .addSelect(`COALESCE(SUM(e.amount) FILTER (WHERE e.status = 'pending'), 0)`, 'open')
    .groupBy('month')
    .getRawMany<{ month: string; paid: string; open: string }>();
  const months = Array.from({ length: 12 }, (_, i) =>
    addMonthsClamped(firstMonth, i, 1).slice(0, 7),
  );
  const monthlyExpenses = months.map((m) => {
    const row = monthly.find((r) => r.month === m);
    return { month: m, paid: row?.paid ?? '0', open: row?.open ?? '0' };
  });

  const byCategory = await em
    .getRepository(Expense)
    .createQueryBuilder('e')
    .innerJoin('e.category', 'c')
    .where(
      `e.organizationId = :org AND e.status <> 'cancelled' AND e.expenseDate BETWEEN :from AND :to`,
      {
        org,
        from: q.from,
        to: q.to,
      },
    )
    .select('c.id', 'categoryId')
    .addSelect('c.name', 'name')
    .addSelect('SUM(e.amount)', 'total')
    .groupBy('c.id')
    .addGroupBy('c.name')
    .orderBy('total', 'DESC')
    .getRawMany<{ categoryId: string; name: string; total: string }>();

  const [upcoming, latest, recentProjects] = await Promise.all([
    ctx
      .repo(Expense)
      .qb('e')
      .leftJoinAndSelect('e.category', 'category')
      .andWhere(`e.status = 'pending' AND e.dueDate BETWEEN :today AND :limit`, {
        today,
        limit: addDays(today, 30),
      })
      .orderBy('e.dueDate', 'ASC')
      .take(6)
      .getMany(),
    ctx
      .repo(Expense)
      .qb('e')
      .leftJoinAndSelect('e.category', 'category')
      .orderBy('e.createdAt', 'DESC')
      .take(6)
      .getMany(),
    ctx
      .repo(Project)
      .qb('p')
      .leftJoinAndSelect('p.product', 'product')
      .leftJoinAndMapOne(
        'p.lastCalculation',
        ProjectCalculation,
        'calc',
        'calc.id = p.lastCalculationId',
      )
      .orderBy('p.updatedAt', 'DESC')
      .take(6)
      .getMany(),
  ]);

  const counted = calcRows.length;
  return {
    period: { from: q.from, to: q.to, today },
    expenses: {
      total: expenseTotals?.total ?? '0',
      paid: expenseTotals?.paid ?? '0',
      pending: expenseTotals?.pending ?? '0',
      count: Number(expenseTotals?.count ?? 0),
      overdue: overdue?.amount ?? '0',
      overdueCount: Number(overdue?.count ?? 0),
    },
    counts: { products, printers, filaments, projects: projectsInPeriod },
    estimates: {
      projectsCounted: counted,
      averageCost: counted ? str(totalCost.div(counted)) : '0',
      potentialRevenue: str(potentialRevenue),
      estimatedProfit: str(estimatedProfit),
    },
    charts: {
      monthlyExpenses,
      expensesByCategory: byCategory,
      costDistribution: COST_KEYS.map((k) => ({ key: k, total: str(distribution[k]) })),
      costVsPrice: calcRows.slice(0, 10).map((r) => ({
        projectId: r.projectId,
        name: r.name,
        totalCost: r.totalCost,
        price: r.primaryPrice,
      })),
      filamentConsumption: [...filamentUse.values()]
        .map((f) => ({ name: f.name, grams: str(f.grams) }))
        .sort((a, b) => Number(b.grams) - Number(a.grams))
        .slice(0, 10),
    },
    lists: {
      upcomingExpenses: upcoming.map((e) => serializeExpense(e, today)),
      latestExpenses: latest.map((e) => serializeExpense(e, today)),
      recentProjects: recentProjects.map((p) => {
        const calc = (p as Project & { lastCalculation?: ProjectCalculation }).lastCalculation;
        return {
          id: p.id,
          name: p.name,
          status: p.status,
          projectDate: p.projectDate,
          productName: p.product?.name ?? null,
          totalCost: calc?.totalCost ?? null,
          primaryPrice: calc?.primaryPrice ?? null,
        };
      }),
    },
  };
}
