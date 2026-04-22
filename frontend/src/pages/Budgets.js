import React, { useEffect, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { api, formatMoney } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

const PERIOD_TYPES = [
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
];

function currentPeriod(type) {
  const now = new Date();
  if (type === "yearly") return String(now.getFullYear());
  if (type === "quarterly") return `${now.getFullYear()}-Q${Math.floor(now.getMonth() / 3) + 1}`;
  return now.toISOString().slice(0, 7);
}

function quarterOptions() {
  const y = new Date().getFullYear();
  const opts = [];
  for (let yy = y - 1; yy <= y + 1; yy++) {
    for (let q = 1; q <= 4; q++) opts.push(`${yy}-Q${q}`);
  }
  return opts;
}

function yearOptions() {
  const y = new Date().getFullYear();
  return [y - 2, y - 1, y, y + 1, y + 2].map(String);
}

export default function Budgets() {
  const { user } = useAuth();
  const [costCenters, setCostCenters] = useState([]);
  const [actuals, setActuals] = useState({ rows: [], start: "", end: "" });
  const [loading, setLoading] = useState(true);
  const [periodType, setPeriodType] = useState("monthly");
  const [period, setPeriod] = useState(currentPeriod("monthly"));
  const [form, setForm] = useState({ cost_center_id: "", amount: "" });

  const isAdmin = user?.role === "org_admin";

  const load = async () => {
    setLoading(true);
    try {
      const [cc, a] = await Promise.all([
        api.get("/cost-centers"),
        api.get(`/budgets/actuals?period=${period}&period_type=${periodType}`),
      ]);
      setCostCenters(cc.data);
      setActuals(a.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [period, periodType]);

  const onPeriodTypeChange = (t) => {
    setPeriodType(t);
    setPeriod(currentPeriod(t));
  };

  const rows = costCenters.map((cc) => {
    const b = actuals.rows.find((x) => x.cost_center_id === cc.id);
    const budget = b ? b.amount : 0;
    const actual = b ? b.actual : 0;
    return {
      cost_center: cc,
      budget,
      actual,
      pct: budget ? (actual / budget) * 100 : 0,
      budget_id: b ? b.id : null,
    };
  });

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/budgets", {
        cost_center_id: form.cost_center_id,
        amount: parseFloat(form.amount),
        period,
        period_type: periodType,
      });
      toast.success("Budget saved");
      setForm({ cost_center_id: "", amount: "" });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed");
    }
  };

  const periodInputs = () => {
    if (periodType === "monthly") {
      return (
        <input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} data-testid="budget-period-monthly" className="finora-input rounded-lg px-3 py-2 text-sm" />
      );
    }
    if (periodType === "quarterly") {
      return (
        <select value={period} onChange={(e) => setPeriod(e.target.value)} data-testid="budget-period-quarterly" className="finora-input rounded-lg px-3 py-2 text-sm">
          {quarterOptions().map((q) => <option key={q} value={q}>{q}</option>)}
        </select>
      );
    }
    return (
      <select value={period} onChange={(e) => setPeriod(e.target.value)} data-testid="budget-period-yearly" className="finora-input rounded-lg px-3 py-2 text-sm">
        {yearOptions().map((y) => <option key={y} value={y}>{y}</option>)}
      </select>
    );
  };

  return (
    <div className="space-y-6" data-testid="budgets-page">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <div className="overline">Budgets</div>
          <h2 className="font-display text-2xl sm:text-3xl tracking-tight">Cost Center Budgets</h2>
          {actuals.start && (
            <p className="text-xs text-[#64748B] font-mono mt-1">
              {actuals.start} → {actuals.end}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 border border-[#1F2924] rounded-lg bg-[#0b100d]">
            {PERIOD_TYPES.map((t) => (
              <button
                key={t.value}
                onClick={() => onPeriodTypeChange(t.value)}
                data-testid={`budget-type-${t.value}`}
                className={`px-3 py-1.5 rounded text-xs font-mono uppercase tracking-widest transition-colors ${periodType === t.value ? "bg-[#10B981]/15 text-[#10B981]" : "text-[#94A3B8] hover:text-[#F8FAFC]"}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {periodInputs()}
        </div>
      </div>

      {isAdmin && (
        <div className="finora-card p-5">
          <h3 className="font-display text-lg mb-3 flex items-center gap-2"><Plus className="w-4 h-4 text-[#10B981]" /> Set {periodType} budget</h3>
          <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <select required value={form.cost_center_id} onChange={(e) => setForm({ ...form, cost_center_id: e.target.value })} data-testid="budget-cc" className="finora-input rounded-lg px-3 py-2.5 text-sm md:col-span-2">
              <option value="">Select cost center…</option>
              {costCenters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input required type="number" step="0.01" placeholder={`${periodType} amount`} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} data-testid="budget-amount" className="finora-input rounded-lg px-3 py-2.5 text-sm" />
            <button type="submit" data-testid="budget-save" className="bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] rounded-lg px-4 py-2.5 text-sm font-medium">Save budget</button>
          </form>
        </div>
      )}

      <div className="finora-card p-6">
        {loading ? (
          <div className="py-8 flex items-center justify-center text-[#94A3B8]"><Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading…</div>
        ) : rows.length === 0 ? (
          <div className="py-8 text-center text-[#64748B]">No cost centers yet.</div>
        ) : (
          <div className="space-y-5">
            {rows.map((r) => (
              <div key={r.cost_center.id} data-testid={`budget-row-${r.cost_center.id}`}>
                <div className="flex items-center justify-between mb-1.5">
                  <div>
                    <div className="font-medium">{r.cost_center.name}</div>
                    {r.cost_center.description && <div className="text-xs text-[#64748B]">{r.cost_center.description}</div>}
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-mono">
                      <span className={r.pct >= 100 ? "text-[#EF4444]" : "text-[#F8FAFC]"}>{formatMoney(r.actual)}</span>
                      <span className="text-[#64748B]"> / {r.budget ? formatMoney(r.budget) : "—"}</span>
                    </div>
                    <div className={`text-[10px] font-mono uppercase tracking-widest ${r.pct >= 100 ? "text-[#EF4444]" : r.pct >= 80 ? "text-[#F59E0B]" : "text-[#94A3B8]"}`}>
                      {r.budget ? `${r.pct.toFixed(0)}% used` : "no budget"}
                    </div>
                  </div>
                </div>
                <div className="h-2 bg-[#1F2924] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${r.pct >= 100 ? "bg-[#EF4444]" : r.pct >= 80 ? "bg-[#F59E0B]" : "bg-[#10B981]"}`}
                    style={{ width: `${r.budget ? Math.min(r.pct, 100) : 0}%`, transition: "width 400ms ease" }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
