import React, { useEffect, useState } from "react";
import { Loader2, Plus, Trash2, Building2, UserCheck } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

export default function CostCenters() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: "", description: "", head_id: "" });
  const isAdmin = user?.role === "org_admin";

  const load = async () => {
    setLoading(true);
    const [cc, m] = await Promise.all([
      api.get("/cost-centers"),
      api.get("/members"),
    ]);
    setItems(cc.data);
    setMembers(m.data);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/cost-centers", form);
      toast.success("Cost center created");
      setForm({ name: "", description: "", head_id: "" });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed");
    }
  };

  const updateHead = async (cc, head_id) => {
    try {
      await api.patch(`/cost-centers/${cc.id}`, {
        name: cc.name,
        description: cc.description,
        head_id: head_id || null,
      });
      toast.success("Head updated");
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
        <p className="text-sm text-[#94A3B8] mt-1">
          Departments used for budgeting and spend attribution. Assign a <strong>Cost Center Admin</strong> from your team to delegate scoped access.
        </p>
      </div>

      {isAdmin && (
        <div className="finora-card p-5">
          <h3 className="font-display text-lg mb-3 flex items-center gap-2"><Plus className="w-4 h-4 text-[#10B981]" /> New cost center</h3>
          <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input required placeholder="Name (e.g. Marketing)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="cc-name" className="finora-input rounded-lg px-3 py-2.5 text-sm" />
            <input placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} data-testid="cc-desc" className="finora-input rounded-lg px-3 py-2.5 text-sm md:col-span-2" />
            <select value={form.head_id} onChange={(e) => setForm({ ...form, head_id: e.target.value })} data-testid="cc-head" className="finora-input rounded-lg px-3 py-2.5 text-sm">
              <option value="">Head (optional)…</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
            </select>
            <button type="submit" data-testid="cc-save" className="bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] rounded-lg px-4 py-2.5 text-sm font-medium md:col-span-4">Create cost center</button>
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

            <div className="mt-4 pt-3 border-t border-[#1F2924]">
              <div className="overline mb-1.5 flex items-center gap-1.5">
                <UserCheck className="w-3 h-3 text-[#10B981]" /> Cost Center Head
              </div>
              {isAdmin ? (
                <select
                  value={cc.head_id || ""}
                  onChange={(e) => updateHead(cc, e.target.value)}
                  data-testid={`cc-head-select-${cc.id}`}
                  className="finora-input rounded-lg px-2 py-1.5 text-sm w-full"
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
                </select>
              ) : (
                <div className="text-sm">
                  {cc.head_name || <span className="text-[#64748B]">Unassigned</span>}
                </div>
              )}
              {cc.head_id && (
                <div className="text-[10px] font-mono uppercase tracking-widest text-[#64748B] mt-1">
                  Assign role <span className="text-[#14B8A6]">Cost Center Admin</span> to give scoped access
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
