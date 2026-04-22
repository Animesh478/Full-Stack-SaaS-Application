import React, { useEffect, useState } from "react";
import { Loader2, Plus, Trash2, Building2, Mail } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

const VENDOR_TYPES = ["SaaS", "Marketing", "Cloud", "Client", "Travel", "Real Estate", "Consulting", "Payments", "Other"];

export default function Vendors() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: "", type: "SaaS", contact: "" });
  const [search, setSearch] = useState("");

  const canManage = ["org_admin", "expense_manager", "accounts_manager"].includes(user?.role);

  const load = async () => {
    setLoading(true);
    const r = await api.get("/vendors");
    setItems(r.data);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/vendors", form);
      toast.success("Vendor added");
      setForm({ name: "", type: "SaaS", contact: "" });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed");
    }
  };

  const remove = async (id) => {
    if (!window.confirm("Delete vendor?")) return;
    try { await api.delete(`/vendors/${id}`); load(); toast.success("Deleted"); }
    catch (err) { toast.error(err?.response?.data?.detail || "Failed"); }
  };

  const filtered = items.filter((v) =>
    v.name.toLowerCase().includes(search.toLowerCase()) ||
    (v.type || "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6" data-testid="vendors-page">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <div className="overline">Directory</div>
          <h2 className="font-display text-2xl sm:text-3xl tracking-tight">Vendors</h2>
          <p className="text-sm text-[#94A3B8] mt-1">Clients, suppliers and services you transact with.</p>
        </div>
        <input
          type="text"
          placeholder="Search vendors…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          data-testid="vendor-search"
          className="finora-input rounded-lg px-3 py-2 text-sm w-64"
        />
      </div>

      {canManage && (
        <div className="finora-card p-5">
          <h3 className="font-display text-lg mb-3 flex items-center gap-2"><Plus className="w-4 h-4 text-[#10B981]" /> New vendor</h3>
          <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input required placeholder="Vendor name (e.g. AWS)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="vendor-name" className="finora-input rounded-lg px-3 py-2.5 text-sm" />
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} data-testid="vendor-type" className="finora-input rounded-lg px-3 py-2.5 text-sm">
              {VENDOR_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input placeholder="Contact (email / phone)" value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} data-testid="vendor-contact" className="finora-input rounded-lg px-3 py-2.5 text-sm" />
            <button type="submit" data-testid="vendor-save" className="bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] rounded-lg px-4 py-2.5 text-sm font-medium">Add vendor</button>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-full py-12 flex items-center justify-center text-[#94A3B8]"><Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading…</div>
        ) : filtered.length === 0 ? (
          <div className="col-span-full py-12 text-center text-[#64748B]">
            {search ? "No vendors match your search." : "No vendors yet."}
          </div>
        ) : filtered.map((v) => (
          <div key={v.id} className="finora-card p-5" data-testid={`vendor-card-${v.id}`}>
            <div className="flex items-start justify-between mb-3">
              <div className="w-9 h-9 rounded-lg bg-[#10B981]/10 border border-[#10B981]/20 flex items-center justify-center">
                <Building2 className="w-4 h-4 text-[#10B981]" />
              </div>
              {canManage && (
                <button onClick={() => remove(v.id)} data-testid={`vendor-delete-${v.id}`} className="p-1.5 rounded text-[#64748B] hover:text-[#EF4444] hover:bg-red-500/5">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="font-display text-lg">{v.name}</div>
            {v.type && <div className="text-xs text-[#10B981] font-mono uppercase tracking-widest mt-1">{v.type}</div>}
            {v.contact && (
              <div className="flex items-center gap-1.5 mt-3 text-xs text-[#94A3B8]">
                <Mail className="w-3.5 h-3.5" />
                <span className="truncate">{v.contact}</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
