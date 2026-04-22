import React, { useEffect, useState } from "react";
import { Loader2, Plus, Trash2, Building2 } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

export default function CostCenters() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: "", description: "", head: "" });
  const isAdmin = user?.role === "org_admin";

  const load = async () => {
    setLoading(true);
    const r = await api.get("/cost-centers");
    setItems(r.data);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/cost-centers", form);
      toast.success("Cost center created");
      setForm({ name: "", description: "", head: "" });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed");
    }
  };

  const remove = async (id) => {
    if (!window.confirm("Delete cost center?")) return;
    try { await api.delete(`/cost-centers/${id}`); load(); toast.success("Deleted"); }
    catch (err) { toast.error(err?.response?.data?.detail || "Failed"); }
  };

  return (
    <div className="space-y-6" data-testid="costcenters-page">
      <div>
        <div className="overline">Organization</div>
        <h2 className="font-display text-2xl sm:text-3xl tracking-tight">Cost Centers</h2>
        <p className="text-sm text-[#94A3B8] mt-1">Departments used for budgeting and spend attribution.</p>
      </div>

      {isAdmin && (
        <div className="finora-card p-5">
          <h3 className="font-display text-lg mb-3 flex items-center gap-2"><Plus className="w-4 h-4 text-[#10B981]" /> New cost center</h3>
          <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input required placeholder="Name (e.g. Marketing)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="cc-name" className="finora-input rounded-lg px-3 py-2.5 text-sm" />
            <input placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} data-testid="cc-desc" className="finora-input rounded-lg px-3 py-2.5 text-sm md:col-span-2" />
            <input placeholder="Department head" value={form.head} onChange={(e) => setForm({ ...form, head: e.target.value })} data-testid="cc-head" className="finora-input rounded-lg px-3 py-2.5 text-sm" />
            <button type="submit" data-testid="cc-save" className="bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] rounded-lg px-4 py-2.5 text-sm font-medium md:col-span-1">Create</button>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-full py-12 flex items-center justify-center text-[#94A3B8]"><Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading…</div>
        ) : items.length === 0 ? (
          <div className="col-span-full py-12 text-center text-[#64748B]">No cost centers yet.</div>
        ) : items.map((cc) => (
          <div key={cc.id} className="finora-card p-5" data-testid={`cc-card-${cc.id}`}>
            <div className="flex items-start justify-between mb-3">
              <div className="w-9 h-9 rounded-lg bg-[#10B981]/10 border border-[#10B981]/20 flex items-center justify-center">
                <Building2 className="w-4 h-4 text-[#10B981]" />
              </div>
              {isAdmin && (
                <button onClick={() => remove(cc.id)} className="p-1.5 rounded text-[#64748B] hover:text-[#EF4444] hover:bg-red-500/5" data-testid={`cc-delete-${cc.id}`}>
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="font-display text-lg">{cc.name}</div>
            {cc.description && <p className="text-sm text-[#94A3B8] mt-1">{cc.description}</p>}
            {cc.head && <div className="text-xs text-[#64748B] mt-3 font-mono uppercase tracking-widest">Head · {cc.head}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
