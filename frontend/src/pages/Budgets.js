import React, { useEffect, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { api, formatMoney } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

export default function Budgets() {
  const { user } = useAuth();
  const [costCenters, setCostCenters] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [form, setForm] = useState({ cost_center_id: "", amount: "" });

  const isAdmin = user?.role === "org_admin";

  const load = async () => {
    setLoading(true);
    const [cc, b, t] = await Promise.all([
      api.get("/cost-centers"),
      api.get(`/budgets?period=${period}`),
      api.get(`/transactions?date_from=${period}-01&date_to=${period}-31&type=expense`),
    ]);
    setCostCenters(cc.data);
    setBudgets(b.data);
    setTransactions(t.data);
    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [period]);

  const actualByCC = transactions.reduce((acc, t) => {
    acc[t.cost_center_id] = (acc[t.cost_center_id] || 0) + t.amount;
    return acc;
  }, {});

  const rows = costCenters.map((cc) => {
    const b = budgets.find((x) => x.cost_center_id === cc.id);
    const actual = actualByCC[cc.id] || 0;
    return {
      cost_center: cc,
      budget: b ? b.amount : 0,
      actual,
      pct: b && b.amount ? (actual / b.amount) * 100 : 0,
    };
  });

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/budgets", {
        cost_center_id: form.cost_center_id,
        amount: parseFloat(form.amount),
        period,
      });
      toast.success("Budget saved");
      setForm({ cost_center_id: "", amount: "" });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed");
    }
  };

  return (
    <div className="space-y-6" data-testid="budgets-page">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <div className="overline">Budgets</div>
          <h2 className="font-display text-2xl sm:text-3xl tracking-tight">Cost Center Budgets</h2>
        </div>
        <input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} data-testid="budget-period" className="finora-input rounded-lg px-3 py-2 text-sm" />
      </div>

      {isAdmin && (
        <div className="finora-card p-5">
          <h3 className="font-display text-lg mb-3 flex items-center gap-2"><Plus className="w-4 h-4 text-[#10B981]" /> Set budget</h3>
          <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <select required value={form.cost_center_id} onChange={(e) => setForm({ ...form, cost_center_id: e.target.value })} data-testid="budget-cc" className="finora-input rounded-lg px-3 py-2.5 text-sm md:col-span-2">
              <option value="">Select cost center…</option>
              {costCenters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input required type="number" step="0.01" placeholder="Amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} data-testid="budget-amount" className="finora-input rounded-lg px-3 py-2.5 text-sm" />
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
                      <span className="text-[#64748B]"> / {formatMoney(r.budget)}</span>
                    </div>
                    <div className={`text-[10px] font-mono uppercase tracking-widest ${r.pct >= 100 ? "text-[#EF4444]" : r.pct >= 80 ? "text-[#F59E0B]" : "text-[#94A3B8]"}`}>
                      {r.pct.toFixed(0)}% used
                    </div>
                  </div>
                </div>
                <div className="h-2 bg-[#1F2924] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${r.pct >= 100 ? "bg-[#EF4444]" : r.pct >= 80 ? "bg-[#F59E0B]" : "bg-[#10B981]"}`}
                    style={{ width: `${Math.min(r.pct, 100)}%`, transition: "width 400ms ease" }}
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
