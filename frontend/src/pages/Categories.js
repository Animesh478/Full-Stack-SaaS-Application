import React, { useEffect, useState } from "react";
import { Loader2, Plus, Trash2, Check, X as XIcon, Tag } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

export default function Categories() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: "", type: "expense", color: "#10B981" });
  const isAdmin = user?.role === "org_admin";
  const canCreate = ["org_admin", "expense_manager", "income_manager", "accounts_manager"].includes(user?.role);

  const load = async () => {
    setLoading(true);
    const r = await api.get("/categories");
    setItems(r.data);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/categories", form);
      toast.success(isAdmin ? "Category approved" : "Category submitted for approval");
      setForm({ name: "", type: "expense", color: "#10B981" });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed");
    }
  };

  const approve = async (id) => {
    try { await api.post(`/categories/${id}/approve`); load(); toast.success("Approved"); }
    catch (err) { toast.error(err?.response?.data?.detail || "Failed"); }
  };
  const reject = async (id) => {
    try { await api.post(`/categories/${id}/reject`); load(); toast.success("Rejected"); }
    catch (err) { toast.error(err?.response?.data?.detail || "Failed"); }
  };
  const remove = async (id) => {
    if (!window.confirm("Delete this category?")) return;
    try { await api.delete(`/categories/${id}`); load(); toast.success("Deleted"); }
    catch (err) { toast.error(err?.response?.data?.detail || "Failed"); }
  };

  const approved = items.filter((c) => c.status === "approved");
  const pending = items.filter((c) => c.status === "pending");

  return (
    <div className="space-y-6" data-testid="categories-page">
      <div>
        <div className="overline">Taxonomy</div>
        <h2 className="font-display text-2xl sm:text-3xl tracking-tight">Categories</h2>
        <p className="text-sm text-[#94A3B8] mt-1">Income & expense categories with admin approval workflow.</p>
      </div>

      {canCreate && (
        <div className="finora-card p-5">
          <h3 className="font-display text-lg mb-3 flex items-center gap-2"><Plus className="w-4 h-4 text-[#10B981]" /> New category</h3>
          <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <input required placeholder="Category name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="cat-name" className="finora-input rounded-lg px-3 py-2.5 text-sm md:col-span-2" />
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} data-testid="cat-type" className="finora-input rounded-lg px-3 py-2.5 text-sm">
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
            <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} data-testid="cat-color" className="finora-input rounded-lg px-2 py-2 text-sm h-10" />
            <button type="submit" data-testid="cat-save" className="bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] rounded-lg px-4 py-2.5 text-sm font-medium">
              {isAdmin ? "Create" : "Submit"}
            </button>
          </form>
          {!isAdmin && <p className="text-xs text-[#64748B] mt-2">Your submission will be queued for Org Admin approval.</p>}
        </div>
      )}

      {isAdmin && pending.length > 0 && (
        <div className="finora-card p-5 border-[#F59E0B]/30">
          <h3 className="font-display text-lg mb-3">Pending approval ({pending.length})</h3>
          <div className="space-y-2">
            {pending.map((c) => (
              <div key={c.id} className="flex items-center gap-3 p-3 bg-[#0b100d] rounded-lg border border-[#1F2924]">
                <span className="w-3 h-3 rounded-full" style={{ background: c.color }} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm">{c.name}</div>
                  <div className="text-xs text-[#64748B]">{c.type}</div>
                </div>
                <button onClick={() => approve(c.id)} data-testid={`cat-approve-${c.id}`} className="p-1.5 rounded text-[#10B981] hover:bg-[#10B981]/10"><Check className="w-4 h-4" /></button>
                <button onClick={() => reject(c.id)} data-testid={`cat-reject-${c.id}`} className="p-1.5 rounded text-[#EF4444] hover:bg-red-500/5"><XIcon className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {["expense", "income"].map((t) => (
          <div key={t} className="finora-card p-5">
            <h3 className="font-display text-lg mb-3 capitalize flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#10B981]" /> {t} categories
            </h3>
            {loading ? (
              <div className="py-6 flex items-center justify-center text-[#94A3B8]"><Loader2 className="w-5 h-5 animate-spin" /></div>
            ) : (
              <div className="space-y-1.5">
                {approved.filter((c) => c.type === t).map((c) => (
                  <div key={c.id} className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-white/5" data-testid={`cat-row-${c.id}`}>
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: c.color }} />
                    <span className="flex-1 text-sm">{c.name}</span>
                    {isAdmin && (
                      <button onClick={() => remove(c.id)} className="p-1 text-[#64748B] hover:text-[#EF4444]"><Trash2 className="w-3.5 h-3.5" /></button>
                    )}
                  </div>
                ))}
                {approved.filter((c) => c.type === t).length === 0 && (
                  <div className="text-xs text-[#64748B] py-4 text-center">No {t} categories</div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
