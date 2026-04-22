import React, { useEffect, useState } from "react";
import {
  TrendingUp, TrendingDown, DollarSign, PiggyBank, Activity,
  Loader2, ArrowUpRight, ArrowDownRight, Layers
} from "lucide-react";
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from "recharts";
import { api, formatMoney } from "@/lib/api";
import { CHART_COLORS } from "@/lib/constants";

const KpiCard = ({ icon: Icon, label, value, sub, trend, testid }) => (
  <div className="finora-card p-5 relative overflow-hidden" data-testid={testid}>
    <div className="flex items-start justify-between mb-3">
      <div className="w-9 h-9 rounded-lg bg-[#10B981]/10 border border-[#10B981]/20 flex items-center justify-center">
        <Icon className="w-4 h-4 text-[#10B981]" />
      </div>
      {trend !== undefined && (
        <div className={`flex items-center gap-1 text-xs ${trend >= 0 ? "text-[#10B981]" : "text-[#EF4444]"}`}>
          {trend >= 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
          {Math.abs(trend).toFixed(1)}%
        </div>
      )}
    </div>
    <div className="overline mb-1">{label}</div>
    <div className="font-display text-3xl tracking-tight">{value}</div>
    {sub && <div className="text-xs text-[#64748B] mt-1">{sub}</div>}
  </div>
);

const TooltipBox = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[#0b100d] border border-[#1F2924] rounded-lg px-3 py-2 text-xs">
      <div className="text-[#94A3B8] mb-1">{label}</div>
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-sm" style={{ background: p.color }} />
          <span className="capitalize text-[#F8FAFC]">{p.name}:</span>
          <span className="font-mono text-[#10B981]">${Number(p.value).toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
};

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/dashboard/overview")
      .then((r) => setData(r.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="py-20 flex items-center justify-center text-[#94A3B8]">
        <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading insights…
      </div>
    );
  }
  if (!data) return null;

  const expenseTrend = data.expense_previous
    ? ((data.expense_current - data.expense_previous) / data.expense_previous) * 100
    : 0;
  const incomeTrend = data.income_previous
    ? ((data.income_current - data.income_previous) / data.income_previous) * 100
    : 0;

  const topCat = data.highest_category;

  return (
    <div className="space-y-6" data-testid="dashboard-page">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="overline">{data.current_month}</div>
          <h2 className="font-display text-2xl sm:text-3xl tracking-tight">Financial Overview</h2>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <KpiCard
          testid="kpi-expenses"
          icon={TrendingDown}
          label="Total Expenses"
          value={formatMoney(data.expense_current)}
          sub={`vs ${formatMoney(data.expense_previous)} last mo`}
          trend={expenseTrend}
        />
        <KpiCard
          testid="kpi-income"
          icon={TrendingUp}
          label="Total Income"
          value={formatMoney(data.income_current)}
          sub={`vs ${formatMoney(data.income_previous)} last mo`}
          trend={incomeTrend}
        />
        <KpiCard
          testid="kpi-net"
          icon={DollarSign}
          label="Net Balance"
          value={formatMoney(data.net_current)}
          sub={data.net_current >= 0 ? "Positive cash flow" : "Deficit"}
        />
        <KpiCard
          testid="kpi-budget"
          icon={PiggyBank}
          label="Budget Utilization"
          value={`${data.budget_utilization.toFixed(0)}%`}
          sub={`of ${formatMoney(data.budget_total)} budget`}
        />
        <KpiCard
          testid="kpi-top-category"
          icon={Layers}
          label="Highest Category"
          value={topCat ? topCat.name : "—"}
          sub={topCat ? formatMoney(topCat.total) : "No spend"}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="finora-card p-6 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="overline">Trend</div>
              <h3 className="font-display text-lg">Income vs Expense · 6 months</h3>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={data.trend} barCategoryGap="30%">
              <CartesianGrid stroke="#1F2924" vertical={false} />
              <XAxis dataKey="month" stroke="#64748B" style={{ fontSize: 12 }} />
              <YAxis stroke="#64748B" style={{ fontSize: 12 }} tickFormatter={(v) => `$${(v/1000).toFixed(0)}k`} />
              <Tooltip content={<TooltipBox />} cursor={{ fill: "rgba(16,185,129,0.05)" }} />
              <Legend wrapperStyle={{ fontSize: 12, color: "#94A3B8" }} />
              <Bar dataKey="income" fill="#10B981" radius={[6, 6, 0, 0]} />
              <Bar dataKey="expense" fill="#14B8A6" fillOpacity={0.55} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="finora-card p-6">
          <div className="overline mb-1">Distribution</div>
          <h3 className="font-display text-lg mb-4">Spend by Category</h3>
          {data.categories.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={data.categories.slice(0, 8)} dataKey="total" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={3}>
                    {data.categories.slice(0, 8).map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<TooltipBox />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="mt-3 space-y-1.5 max-h-40 overflow-y-auto">
                {data.categories.slice(0, 8).map((c, i) => (
                  <div key={c.id} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2 h-2 rounded-sm flex-shrink-0" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                      <span className="truncate">{c.name}</span>
                    </div>
                    <span className="font-mono text-[#94A3B8]">{formatMoney(c.total)}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="text-sm text-[#64748B] py-8 text-center">No expense data yet</div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="finora-card p-6">
          <div className="overline mb-1">Trend</div>
          <h3 className="font-display text-lg mb-4">Monthly Expense Flow</h3>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={data.trend}>
              <CartesianGrid stroke="#1F2924" vertical={false} />
              <XAxis dataKey="month" stroke="#64748B" style={{ fontSize: 12 }} />
              <YAxis stroke="#64748B" style={{ fontSize: 12 }} tickFormatter={(v) => `$${(v/1000).toFixed(0)}k`} />
              <Tooltip content={<TooltipBox />} />
              <Line type="monotone" dataKey="expense" stroke="#10B981" strokeWidth={2.5} dot={{ r: 3, fill: "#10B981" }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="finora-card p-6">
          <div className="overline mb-1">Comparison</div>
          <h3 className="font-display text-lg mb-4">Budget vs Actual · This Month</h3>
          {data.budget_compare.length > 0 ? (
            <div className="space-y-3">
              {data.budget_compare.map((b) => {
                const pct = b.budget ? (b.actual / b.budget) * 100 : 0;
                const over = pct >= 100;
                return (
                  <div key={b.cost_center_id}>
                    <div className="flex items-center justify-between text-sm mb-1.5">
                      <span>{b.cost_center_name}</span>
                      <span className={`font-mono text-xs ${over ? "text-[#EF4444]" : "text-[#94A3B8]"}`}>
                        {formatMoney(b.actual)} / {formatMoney(b.budget)}
                      </span>
                    </div>
                    <div className="h-2 bg-[#1F2924] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${over ? "bg-[#EF4444]" : "bg-[#10B981]"}`}
                        style={{ width: `${Math.min(pct, 100)}%`, transition: "width 400ms ease" }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-sm text-[#64748B] py-8 text-center">No budgets defined this month</div>
          )}
        </div>
      </div>

      <div className="finora-card p-6">
        <div className="overline mb-1">Cost Centers</div>
        <h3 className="font-display text-lg mb-4">Spend by Department · This Month</h3>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={data.cost_centers.slice(0, 8)} layout="vertical">
            <CartesianGrid stroke="#1F2924" horizontal={false} />
            <XAxis type="number" stroke="#64748B" style={{ fontSize: 12 }} tickFormatter={(v) => `$${(v/1000).toFixed(0)}k`} />
            <YAxis type="category" dataKey="name" stroke="#94A3B8" style={{ fontSize: 12 }} width={120} />
            <Tooltip content={<TooltipBox />} cursor={{ fill: "rgba(16,185,129,0.05)" }} />
            <Bar dataKey="total" fill="#10B981" radius={[0, 6, 6, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
