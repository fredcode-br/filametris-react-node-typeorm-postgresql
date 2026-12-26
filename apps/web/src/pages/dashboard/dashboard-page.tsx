import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Box,
  Calculator,
  Disc3,
  FolderKanban,
  Plus,
  Printer,
  Receipt,
  Table2,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import { ErrorState, LoadingRows, PageHeader, StatusBadge } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/misc';
import { http } from '@/lib/api';
import { formatDate, formatMoney, formatNumber, monthRange } from '@/lib/format';
import { COST_KEY_LABELS, EXPENSE_STATUS, PROJECT_STATUS } from '@/lib/labels';
import type { DashboardData } from '@/lib/types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Tip = TooltipContentProps<any, any>;
import { cn } from '@/lib/utils';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const monthLabel = (m: string) => {
  const [y, mm] = m.split('-');
  return `${MONTHS[Number(mm) - 1]}/${y?.slice(2)}`;
};
const compactMoney = (v: number) =>
  v >= 1000 ? `R$ ${formatNumber(v / 1000, 1)} mil` : `R$ ${formatNumber(v, 0)}`;

const PRESETS: { label: string; range: () => { from: string; to: string } }[] = [
  { label: 'Este mês', range: () => monthRange() },
  {
    label: 'Mês passado',
    range: () => {
      const d = new Date();
      return monthRange(new Date(d.getFullYear(), d.getMonth() - 1, 1));
    },
  },
  {
    label: 'Este ano',
    range: () => {
      const y = new Date().getFullYear();
      return { from: `${y}-01-01`, to: `${y}-12-31` };
    },
  },
];

export default function DashboardPage() {
  const [range, setRange] = useState(monthRange);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard', range],
    queryFn: () => http.get<DashboardData>('/dashboard', range),
    placeholderData: (prev) => prev,
  });

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Visão geral do período."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/calculadora">
                <Calculator /> Calculadora
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/despesas">
                <Receipt /> Despesa
              </Link>
            </Button>
            <Button asChild>
              <Link to="/projetos/novo">
                <Plus /> Projeto
              </Link>
            </Button>
          </>
        }
      />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        {PRESETS.map((p) => {
          const r = p.range();
          const active = r.from === range.from && r.to === range.to;
          return (
            <Button
              key={p.label}
              size="sm"
              variant={active ? 'secondary' : 'ghost'}
              onClick={() => setRange(r)}
              aria-pressed={active}
            >
              {p.label}
            </Button>
          );
        })}
        <div className="flex w-full items-center gap-1 sm:w-auto">
          <Input
            type="date"
            className="min-w-0 flex-1 px-2 max-sm:[&::-webkit-calendar-picker-indicator]:hidden sm:h-8 sm:w-36 sm:flex-none sm:px-3"
            value={range.from}
            onChange={(e) => e.target.value && setRange((r) => ({ ...r, from: e.target.value }))}
            aria-label="Início do período"
          />
          <span className="text-sm text-muted-foreground">a</span>
          <Input
            type="date"
            className="min-w-0 flex-1 px-2 max-sm:[&::-webkit-calendar-picker-indicator]:hidden sm:h-8 sm:w-36 sm:flex-none sm:px-3"
            value={range.to}
            onChange={(e) => e.target.value && setRange((r) => ({ ...r, to: e.target.value }))}
            aria-label="Fim do período"
          />
        </div>
      </div>
      {error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <LoadingRows rows={8} />
      ) : (
        <Dashboard data={data} />
      )}
    </>
  );
}

function Tile({
  label,
  value,
  hint,
  tone,
  to,
}: {
  label: string;
  value: string;
  hint?: React.ReactNode;
  tone?: string;
  to?: string;
}) {
  const body = (
    <Card className={cn('h-full p-4', to && 'transition-colors hover:bg-accent/40')}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn('tabular mt-1 text-lg font-semibold sm:text-2xl tracking-tight', tone)}>
        {value}
      </p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </Card>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

function Dashboard({ data }: { data: DashboardData }) {
  const { expenses, estimates, counts, charts, lists } = data;
  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile
          label="Despesas do período"
          value={formatMoney(expenses.total)}
          hint={`${expenses.count} lançamentos`}
          to="/despesas"
        />
        <Tile
          label="Pago"
          value={formatMoney(expenses.paid)}
          hint={`A pagar: ${formatMoney(expenses.pending)}`}
        />
        <Tile
          label="Vencido"
          value={formatMoney(expenses.overdue)}
          tone={Number(expenses.overdue) > 0 ? 'text-destructive' : undefined}
          hint={
            expenses.overdueCount > 0 ? (
              <span className="inline-flex items-center gap-1 text-destructive">
                <AlertTriangle className="size-3" /> {expenses.overdueCount}{' '}
                {expenses.overdueCount === 1 ? 'conta vencida' : 'contas vencidas'}
              </span>
            ) : (
              'Nada vencido'
            )
          }
          to="/despesas?status=overdue"
        />
        <Tile
          label="Lucro estimado dos projetos"
          value={formatMoney(estimates.estimatedProfit)}
          hint={`Receita potencial ${formatMoney(estimates.potentialRevenue)} · ${estimates.projectsCounted} projetos`}
          to="/projetos"
        />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Counter icon={FolderKanban} label="Projetos" value={counts.projects} to="/projetos" />
        <Counter icon={Box} label="Produtos" value={counts.products} to="/produtos" />
        <Counter icon={Disc3} label="Filamentos" value={counts.filaments} to="/filamentos" />
        <Counter icon={Printer} label="Impressoras" value={counts.printers} to="/impressoras" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          title="Despesas por mês"
          description="Últimos 12 meses até o fim do período"
          empty={!charts.monthlyExpenses.some((m) => Number(m.paid) + Number(m.open) > 0)}
          table={{
            head: ['Mês', 'Pago', 'Em aberto'],
            rows: charts.monthlyExpenses.map((m) => [
              monthLabel(m.month),
              formatMoney(m.paid),
              formatMoney(m.open),
            ]),
          }}
        >
          <BarChart
            data={charts.monthlyExpenses.map((m) => ({
              month: monthLabel(m.month),
              paid: Number(m.paid),
              open: Number(m.open),
            }))}
            barCategoryGap="25%"
            margin={{ top: 8, right: 8 }}
          >
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              fontSize={11}
              stroke="var(--muted-foreground)"
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              fontSize={11}
              width={84}
              tickFormatter={compactMoney}
              stroke="var(--muted-foreground)"
            />
            <Tooltip content={MoneyTooltip} cursor={{ fill: 'var(--muted)', opacity: 0.6 }} />
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
            <Bar
              dataKey="paid"
              name="Pago"
              stackId="a"
              fill="var(--chart-1)"
              stroke="var(--card)"
              strokeWidth={1}
            />
            <Bar
              dataKey="open"
              name="Em aberto"
              stackId="a"
              fill="var(--chart-2)"
              radius={[4, 4, 0, 0]}
              stroke="var(--card)"
              strokeWidth={1}
            />
          </BarChart>
        </ChartCard>
        <ChartCard
          title="Despesas por categoria"
          description="No período, sem as canceladas"
          empty={!charts.expensesByCategory.length}
          height={Math.max(90, charts.expensesByCategory.length * 38 + 16)}
          table={{
            head: ['Categoria', 'Total'],
            rows: charts.expensesByCategory.map((c) => [c.name, formatMoney(c.total)]),
          }}
        >
          <HBar
            data={charts.expensesByCategory.map((c) => ({ name: c.name, value: Number(c.total) }))}
          />
        </ChartCard>
        <ChartCard
          title="Para onde vai o custo"
          description="Soma dos projetos do período, por tipo de custo"
          empty={!charts.costDistribution.some((c) => Number(c.total) > 0)}
          height={Math.max(90, charts.costDistribution.length * 38 + 16)}
          table={{
            head: ['Tipo', 'Total'],
            rows: charts.costDistribution.map((c) => [
              COST_KEY_LABELS[c.key] ?? c.key,
              formatMoney(c.total),
            ]),
          }}
        >
          <HBar
            data={charts.costDistribution
              .map((c) => ({ name: COST_KEY_LABELS[c.key] ?? c.key, value: Number(c.total) }))
              .filter((c) => c.value > 0)
              .sort((a, b) => b.value - a.value)}
          />
        </ChartCard>
        <ChartCard
          title="Custo × preço por projeto"
          description="Lote inteiro, canal principal"
          empty={!charts.costVsPrice.length}
          table={{
            head: ['Projeto', 'Custo', 'Preço'],
            rows: charts.costVsPrice.map((c) => [
              c.name,
              formatMoney(c.totalCost),
              formatMoney(c.price),
            ]),
          }}
        >
          <BarChart
            data={charts.costVsPrice.map((c) => ({
              name: c.name,
              cost: Number(c.totalCost),
              price: Number(c.price ?? 0),
            }))}
            barGap={2}
            barCategoryGap="25%"
            margin={{ top: 8, right: 8 }}
          >
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="name"
              tickLine={false}
              axisLine={false}
              fontSize={11}
              stroke="var(--muted-foreground)"
              interval={0}
              tickFormatter={(v: string) => (v.length > 12 ? `${v.slice(0, 11)}…` : v)}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              fontSize={11}
              width={84}
              tickFormatter={compactMoney}
              stroke="var(--muted-foreground)"
            />
            <Tooltip content={MoneyTooltip} cursor={{ fill: 'var(--muted)', opacity: 0.6 }} />
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
            <Bar
              dataKey="cost"
              name="Custo"
              fill="var(--chart-1)"
              radius={[4, 4, 0, 0]}
              maxBarSize={48}
            />
            <Bar
              dataKey="price"
              name="Preço"
              fill="var(--chart-2)"
              radius={[4, 4, 0, 0]}
              maxBarSize={48}
            />
          </BarChart>
        </ChartCard>
        <ChartCard
          title="Consumo de filamento"
          description="Gramas nos projetos do período"
          empty={!charts.filamentConsumption.length}
          height={Math.max(90, charts.filamentConsumption.length * 38 + 16)}
          table={{
            head: ['Filamento', 'Gramas'],
            rows: charts.filamentConsumption.map((f) => [f.name, `${formatNumber(f.grams, 1)} g`]),
          }}
        >
          <HBar
            data={charts.filamentConsumption.map((f) => ({ name: f.name, value: Number(f.grams) }))}
            unit="g"
          />
        </ChartCard>
        <Card>
          <CardHeader>
            <CardTitle>Próximos vencimentos</CardTitle>
          </CardHeader>
          <CardContent>
            {!lists.upcomingExpenses.length ? (
              <p className="text-sm text-muted-foreground">Nenhuma conta a vencer.</p>
            ) : (
              <ul className="divide-y text-sm">
                {lists.upcomingExpenses.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{e.description}</span>
                      <span className="text-xs text-muted-foreground">
                        vence {formatDate(e.dueDate ?? e.expenseDate)}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <StatusBadge map={EXPENSE_STATUS} value={e.displayStatus} />
                      <span className="tabular font-medium">{formatMoney(e.amount)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Projetos recentes</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/projetos">Ver todos</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {!lists.recentProjects.length ? (
              <p className="text-sm text-muted-foreground">Nenhum projeto ainda.</p>
            ) : (
              <ul className="divide-y text-sm">
                {lists.recentProjects.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                    <Link to={`/projetos/${p.id}`} className="min-w-0">
                      <span className="block truncate font-medium hover:underline">{p.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatDate(p.projectDate)}
                        {p.productName && ` · ${p.productName}`}
                      </span>
                    </Link>
                    <span className="flex items-center gap-2">
                      <StatusBadge map={PROJECT_STATUS} value={p.status} />
                      <span className="tabular">{formatMoney(p.totalCost)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Últimas despesas</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/despesas">Ver todas</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {!lists.latestExpenses.length ? (
              <p className="text-sm text-muted-foreground">Nenhuma despesa ainda.</p>
            ) : (
              <ul className="divide-y text-sm">
                {lists.latestExpenses.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{e.description}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatDate(e.expenseDate)} · {e.category?.name}
                      </span>
                    </span>
                    <span className="tabular font-medium">{formatMoney(e.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Counter({
  icon: Icon,
  label,
  value,
  to,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  to: string;
}) {
  return (
    <Link
      to={to}
      className="flex items-center gap-3 rounded-xl border bg-card p-3 shadow-xs transition-colors hover:bg-accent/40"
    >
      <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="size-4" />
      </span>
      <span>
        <span className="tabular block text-lg leading-tight font-semibold">{value}</span>
        <span className="text-xs text-muted-foreground">{label}</span>
      </span>
    </Link>
  );
}

function ChartCard({
  title,
  description,
  empty,
  height = 240,
  table,
  children,
}: {
  title: string;
  description?: string;
  empty: boolean;
  height?: number;
  table: { head: string[]; rows: string[][] };
  children: React.ReactElement;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {!empty && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setAsTable((t) => !t)}
            aria-pressed={asTable}
            aria-label={asTable ? 'Ver gráfico' : 'Ver como tabela'}
            title={asTable ? 'Ver gráfico' : 'Ver como tabela'}
          >
            <Table2 />
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {empty ? (
          <p className="flex h-32 items-center justify-center text-sm text-muted-foreground">
            Sem dados no período.
          </p>
        ) : asTable ? (
          <Table>
            <THead>
              <TR>
                {table.head.map((h, i) => (
                  <TH key={h} className={i ? 'text-right' : undefined}>
                    {h}
                  </TH>
                ))}
              </TR>
            </THead>
            <TBody>
              {table.rows.map((r, i) => (
                <TR key={i}>
                  {r.map((c, j) => (
                    <TD key={j} className={j ? 'tabular text-right' : undefined}>
                      {c}
                    </TD>
                  ))}
                </TR>
              ))}
            </TBody>
          </Table>
        ) : (
          <div style={{ height }} role="img" aria-label={`Gráfico: ${title}`}>
            <ResponsiveContainer width="100%" height="100%">
              {children}
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function HBar({ data, unit }: { data: { name: string; value: number }[]; unit?: 'g' }) {
  const fmt = (v: number) => (unit === 'g' ? `${formatNumber(v, 0)} g` : formatMoney(v));
  return (
    <BarChart data={data} layout="vertical" margin={{ left: 0, right: 80 }} barCategoryGap={6}>
      <XAxis type="number" hide />
      <YAxis
        type="category"
        dataKey="name"
        width={124}
        tickLine={false}
        axisLine={false}
        fontSize={12}
        stroke="var(--muted-foreground)"
        tickFormatter={(v: string) => (v.length > 20 ? `${v.slice(0, 19)}…` : v)}
      />
      <Tooltip
        cursor={{ fill: 'var(--muted)', opacity: 0.6 }}
        content={(p: Tip) => (
          <TooltipBox
            title={String(p.label ?? '')}
            rows={
              p.active
                ? (p.payload ?? []).map((x) => ({ name: '', value: fmt(Number(x.value)) }))
                : []
            }
          />
        )}
      />
      <Bar
        dataKey="value"
        fill="var(--chart-1)"
        radius={[0, 4, 4, 0]}
        maxBarSize={26}
        label={{
          position: 'right',
          fontSize: 11,
          fill: 'var(--foreground)',
          formatter: (v: unknown) => fmt(Number(v)),
        }}
      />
    </BarChart>
  );
}

function TooltipBox({
  title,
  rows,
}: {
  title: string;
  rows: { name: string; value: string; color?: string }[];
}) {
  if (!rows.length) return null;
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium">{title}</p>
      {rows.map((r, i) => (
        <p key={i} className="flex items-center gap-2">
          {r.color && <span className="size-2 rounded-full" style={{ background: r.color }} />}
          {r.name && <span className="text-muted-foreground">{r.name}</span>}
          <span className="tabular ml-auto font-medium">{r.value}</span>
        </p>
      ))}
    </div>
  );
}

function MoneyTooltip(p: Tip) {
  if (!p.active || !p.payload?.length) return null;
  return (
    <TooltipBox
      title={String(p.label ?? '')}
      rows={p.payload.map((x) => ({
        name: String(x.name ?? ''),
        value: formatMoney(Number(x.value)),
        color: String(x.color ?? x.fill ?? ''),
      }))}
    />
  );
}
