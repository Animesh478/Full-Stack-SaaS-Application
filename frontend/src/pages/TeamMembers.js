import React, { useEffect, useState } from "react";
import { Loader2, Plus, Trash2, ChevronDown } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { ROLES, ROLE_COLORS, ROLE_LABELS } from "@/lib/constants";
import { toast } from "sonner";

export default function TeamMembers() {
  const { user } = useAuth();
  const [members, setMembers] = useState([]);
  const [costCenters, setCostCenters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [invited, setInvited] = useState(null);
  const [form, setForm] = useState({ email: "", full_name: "", role: "viewer", job_title: "", cost_center_ids: [] });
  const [expandedId, setExpandedId] = useState(null);
  const isAdmin = user?.role === "org_admin";

  const load = async () => {
    setLoading(true);
    const [m, cc] = await Promise.all([
      api.get("/members"),
      api.get("/cost-centers"),
    ]);
    setMembers(m.data);
    setCostCenters(cc.data);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const invite = async (e) => {
    e.preventDefault();
    try {
      const r = await api.post("/members", form);
      setInvited(r.data);
      setForm({ email: "", full_name: "", role: "viewer", job_title: "", cost_center_ids: [] });
      toast.success("Member invited");
      load();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed");
    }
  };

  const remove = async (id) => {
    if (!window.confirm("Remove this member?")) return;
    try { await api.delete(`/members/${id}`); load(); toast.success("Removed"); }
    catch (err) { toast.error(err?.response?.data?.detail || "Failed"); }
  };

  const changeRole = async (id, role) => {
    try { await api.patch(`/members/${id}`, { role }); load(); toast.success("Role updated"); }
    catch (err) { toast.error(err?.response?.data?.detail || "Failed"); }
  };

  const toggleCostCenter = async (member, ccId) => {
    const next = member.cost_center_ids?.includes(ccId)
      ? member.cost_center_ids.filter((x) => x !== ccId)
      : [...(member.cost_center_ids || []), ccId];
    try { await api.patch(`/members/${member.id}`, { cost_center_ids: next }); load(); }
    catch (err) { toast.error(err?.response?.data?.detail || "Failed"); }
  };

  const toggleFormCC = (ccId) => {
    setForm((f) => ({
      ...f,
      cost_center_ids: f.cost_center_ids.includes(ccId)
        ? f.cost_center_ids.filter((x) => x !== ccId)
        : [...f.cost_center_ids, ccId],
    }));
  };

  return (
    <div className="space-y-6" data-testid="team-page">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <div className="overline">Organization</div>
          <h2 className="font-display text-2xl sm:text-3xl tracking-tight">Team Members</h2>
          <p className="text-sm text-[#94A3B8] mt-1">
            Invite teammates. <strong>Cost Center Admins</strong> only see data for cost centers they're assigned to.
          </p>
        </div>
        {isAdmin && (
          <button onClick={() => setShowForm((s) => !s)} data-testid="team-invite-btn" className="flex items-center gap-2 bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] px-3 py-2 rounded-lg text-sm font-medium">
            <Plus className="w-4 h-4" /> Invite member
          </button>
        )}
      </div>

      {invited && (
        <div className="finora-card p-5 border-[#10B981]/30">
          <div className="overline mb-2">Invite created</div>
          <p className="text-sm">
            <strong>{invited.full_name}</strong> · {invited.email} · role <span className={ROLE_COLORS[invited.role]}>{ROLE_LABELS[invited.role]}</span>
          </p>
          <p className="text-xs text-[#94A3B8] mt-2">Temporary password (share securely — demo only):</p>
          <code className="block mt-1 font-mono text-sm bg-[#0b100d] border border-[#1F2924] rounded-lg px-3 py-2 text-[#10B981]">{invited.temp_password}</code>
          <button onClick={() => setInvited(null)} className="mt-3 text-xs text-[#64748B] hover:text-[#F8FAFC]">Dismiss</button>
        </div>
      )}

      {showForm && isAdmin && (
        <div className="finora-card p-5">
          <form onSubmit={invite} className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <input required placeholder="Full name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} data-testid="team-form-name" className="finora-input rounded-lg px-3 py-2.5 text-sm" />
            <input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} data-testid="team-form-email" className="finora-input rounded-lg px-3 py-2.5 text-sm" />
            <input placeholder="Job title" value={form.job_title} onChange={(e) => setForm({ ...form, job_title: e.target.value })} data-testid="team-form-title" className="finora-input rounded-lg px-3 py-2.5 text-sm" />
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} data-testid="team-form-role" className="finora-input rounded-lg px-3 py-2.5 text-sm">
              {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
            <button type="submit" data-testid="team-form-submit" className="bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] rounded-lg px-4 py-2.5 text-sm font-medium">Send invite</button>

            {form.role === "cost_center_admin" && (
              <div className="md:col-span-5 p-4 rounded-lg border border-[#14B8A6]/30 bg-[#14B8A6]/5" data-testid="team-form-cc-section">
                <div className="overline mb-2 text-[#14B8A6]">Assign cost centers · required for Cost Center Admin</div>
                <div className="flex flex-wrap gap-2">
                  {costCenters.map((cc) => (
                    <label key={cc.id} className={`flex items-center gap-2 px-3 py-1.5 rounded-full border cursor-pointer transition-colors ${form.cost_center_ids.includes(cc.id) ? "bg-[#10B981]/15 border-[#10B981]/50 text-[#10B981]" : "border-[#1F2924] text-[#94A3B8] hover:border-[#10B981]/30"}`}>
                      <input type="checkbox" className="accent-[#10B981]" checked={form.cost_center_ids.includes(cc.id)} onChange={() => toggleFormCC(cc.id)} />
                      <span className="text-sm">{cc.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </form>
        </div>
      )}

      <div className="finora-card overflow-hidden">
        {loading ? (
          <div className="py-12 flex items-center justify-center text-[#94A3B8]"><Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading…</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#0b100d] border-b border-[#1F2924]">
                <tr className="text-left">
                  <th className="px-4 py-3 overline">Name</th>
                  <th className="px-4 py-3 overline">Email</th>
                  <th className="px-4 py-3 overline">Role</th>
                  <th className="px-4 py-3 overline">Scope</th>
                  <th className="px-4 py-3 overline">Status</th>
                  <th className="px-4 py-3 overline"></th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const isScoped = m.role === "cost_center_admin";
                  const scopeNames = (m.cost_center_ids || [])
                    .map((id) => costCenters.find((c) => c.id === id)?.name)
                    .filter(Boolean);
                  return (
                    <React.Fragment key={m.id}>
                      <tr className="border-b border-[#1F2924] last:border-0 hover:bg-white/[0.02]" data-testid={`team-row-${m.id}`}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-[#10B981]/10 border border-[#10B981]/20 flex items-center justify-center text-[#10B981] text-xs font-semibold">
                              {(m.full_name || "U").split(" ").map((n) => n[0]).slice(0, 2).join("")}
                            </div>
                            <div>
                              <div className="font-medium">{m.full_name}</div>
                              {m.job_title && <div className="text-xs text-[#64748B]">{m.job_title}</div>}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[#94A3B8]">{m.email}</td>
                        <td className="px-4 py-3">
                          {isAdmin && m.id !== user.id ? (
                            <select value={m.role} onChange={(e) => changeRole(m.id, e.target.value)} data-testid={`team-role-${m.id}`} className="finora-input rounded-lg px-2 py-1 text-xs">
                              {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                            </select>
                          ) : (
                            <span className={`text-xs font-mono uppercase tracking-widest ${ROLE_COLORS[m.role]}`}>{ROLE_LABELS[m.role]}</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {isScoped ? (
                            <button
                              onClick={() => setExpandedId(expandedId === m.id ? null : m.id)}
                              data-testid={`team-scope-toggle-${m.id}`}
                              className="flex items-center gap-1 text-xs text-[#14B8A6] hover:underline"
                            >
                              {scopeNames.length ? `${scopeNames.length} CC` : "No CC assigned"}
                              <ChevronDown className={`w-3 h-3 transition-transform ${expandedId === m.id ? "rotate-180" : ""}`} />
                            </button>
                          ) : (
                            <span className="text-xs text-[#64748B]">All</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`text-[10px] font-mono uppercase tracking-widest ${m.status === "active" ? "text-[#10B981]" : m.status === "invited" ? "text-[#F59E0B]" : "text-[#64748B]"}`}>
                            {m.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {isAdmin && m.id !== user.id && (
                            <button onClick={() => remove(m.id)} data-testid={`team-remove-${m.id}`} className="p-1.5 rounded text-[#64748B] hover:text-[#EF4444] hover:bg-red-500/5">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                      {expandedId === m.id && isScoped && (
                        <tr className="bg-[#0b100d]">
                          <td colSpan={6} className="px-4 py-4">
                            <div className="overline mb-2 text-[#14B8A6]">Assigned cost centers</div>
                            <div className="flex flex-wrap gap-2">
                              {costCenters.map((cc) => {
                                const on = m.cost_center_ids?.includes(cc.id);
                                return (
                                  <button
                                    key={cc.id}
                                    disabled={!isAdmin}
                                    onClick={() => toggleCostCenter(m, cc.id)}
                                    data-testid={`team-cc-toggle-${m.id}-${cc.id}`}
                                    className={`px-3 py-1.5 rounded-full border text-sm transition-colors ${on ? "bg-[#10B981]/15 border-[#10B981]/50 text-[#10B981]" : "border-[#1F2924] text-[#94A3B8] hover:border-[#10B981]/30"} ${!isAdmin ? "cursor-default" : ""}`}
                                  >
                                    {cc.name}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
