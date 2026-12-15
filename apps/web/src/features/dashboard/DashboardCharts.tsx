import { useTranslation } from 'react-i18next';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CHART_PALETTE, PAISE_PER_RUPEE } from '@/config/constants';
import { formatPaise } from '@/lib/money';
import type { DashboardSeriesPoint, ExpenseCategoryRow, IncomeAccountKindRow } from './api';

export interface DashboardChartsProps {
  series: DashboardSeriesPoint[];
  expenseByCategory: ExpenseCategoryRow[];
  incomeByKind: IncomeAccountKindRow[];
}

function formatTooltipRupees(value: unknown): string {
  const num = typeof value === 'number' ? value : Number(value ?? 0);
  if (!Number.isFinite(num)) {
    return formatPaise(0);
  }
  return formatPaise(Math.round(num * PAISE_PER_RUPEE));
}

export default function DashboardCharts({
  series,
  expenseByCategory,
  incomeByKind,
}: DashboardChartsProps) {
  const { t } = useTranslation();

  const hasFlowData = series.some((pt) => pt.inPaise > 0 || pt.outPaise > 0);
  const incomeChartRows = incomeByKind.map((row) => ({
    ...row,
    label: t(`accounts.kinds.${row.kind}`),
  }));

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {/* (a) Daily In vs Out Bar Chart */}
      <Card role="region" aria-label={t('dashboard.dailyInOutTitle')}>
        <CardHeader>
          <CardTitle>{t('dashboard.dailyInOutTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          {!hasFlowData ? (
            <p className="py-12 text-center text-sm text-[var(--text-muted)]">
              {t('dashboard.noChartData')}
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={formatTooltipRupees} />
                  <Legend />
                  <Bar
                    dataKey="inRupees"
                    name={t('transactions.moneyIn')}
                    fill="#059669"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="outRupees"
                    name={t('transactions.moneyOut')}
                    fill="#e11d48"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* (b) Balance Trend Line/Area Chart */}
      <Card role="region" aria-label={t('dashboard.balanceTrendTitle')}>
        <CardHeader>
          <CardTitle>{t('dashboard.balanceTrendTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          {series.length === 0 ? (
            <p className="py-12 text-center text-sm text-[var(--text-muted)]">
              {t('dashboard.noChartData')}
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={formatTooltipRupees} />
                  <Area
                    type="monotone"
                    dataKey="closingRupees"
                    name={t('dashboard.totalBalance')}
                    stroke="#0f766e"
                    fill="#0f766e"
                    fillOpacity={0.14}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* (c) Expense by Category Donut + Ranked List */}
      <Card role="region" aria-label={t('dashboard.expenseByCategoryTitle')}>
        <CardHeader>
          <CardTitle>{t('dashboard.expenseByCategoryTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          {expenseByCategory.length === 0 ? (
            <p className="py-12 text-center text-sm text-[var(--text-muted)]">
              {t('dashboard.noChartData')}
            </p>
          ) : (
            <div className="grid items-center gap-4 sm:grid-cols-2">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={expenseByCategory.map((item) => ({
                        name: item.categoryName,
                        value: item.totalPaise / PAISE_PER_RUPEE,
                      }))}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={45}
                      outerRadius={78}
                      paddingAngle={2}
                    >
                      {expenseByCategory.map((item, idx) => (
                        <Cell
                          key={item.categoryId ?? item.categoryName}
                          fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={formatTooltipRupees} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <ul className="space-y-2 text-sm">
                {expenseByCategory.map((item, idx) => (
                  <li
                    key={item.categoryId ?? item.categoryName}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="inline-flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length] }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.categoryName}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-xs font-semibold">
                      {formatPaise(item.totalPaise)} ({item.sharePercent}%)
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      {/* (d) Cash vs UPI vs Bank Income Split */}
      <Card role="region" aria-label={t('dashboard.incomeSplitTitle')}>
        <CardHeader>
          <CardTitle>{t('dashboard.incomeSplitTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          {incomeChartRows.length === 0 ? (
            <p className="py-12 text-center text-sm text-[var(--text-muted)]">
              {t('dashboard.noChartData')}
            </p>
          ) : (
            <div className="space-y-4">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={incomeChartRows} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="label" width={64} tick={{ fontSize: 12 }} />
                    <Tooltip formatter={formatTooltipRupees} />
                    <Bar dataKey="rupees" name={t('transactions.moneyIn')} radius={[0, 6, 6, 0]}>
                      {incomeChartRows.map((row, idx) => (
                        <Cell key={row.kind} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
