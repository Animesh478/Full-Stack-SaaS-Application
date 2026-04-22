import React, { useEffect, useState } from "react";
import { Loader2, Shield } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

export default function AuditLogs() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.get("/audit-logs")
      .then((r) => setItems(r.data))
      .catch((e) => setError(e?.response?.data?.detail || "Access denied"))
      .finally(() => setLoading(false));
  }, []);

  const canView = ["org_admin", "auditor"].includes(user?.role);

  return (
    <div className="space-y-6" data-testid="audit-page">
      <div>
        <div className="overline">Compliance</div>
        <h2 className="font-display text-2xl sm:text-3xl tracking-tight">Audit Logs</h2>
        <p className="text-sm text-[#94A3B8] mt-1">Immutable timeline of every financial action.</p>
      </div>

      {!canView || error ? (
        <div className="finora-card p-10 text-center">
          <Shield className="w-10 h-10 text-[#64748B] mx-auto mb-3" />
          <p className="text-sm text-[#94A3B8]">Only Org Admin and Auditor can view audit logs.</p>
        </div>
      ) : loading ? (
        <div className="py-12 flex items-center justify-center text-[#94A3B8]"><Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading…</div>
      ) : (
        <div className="finora-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#0b100d] border-b border-[#1F2924]">
                <tr className="text-left">
                  <th className="px-4 py-3 overline">Timestamp</th>
                  <th className="px-4 py-3 overline">User</th>
                  <th className="px-4 py-3 overline">Action</th>
                  <th className="px-4 py-3 overline">Entity</th>
                  <th className="px-4 py-3 overline">Details</th>
                </tr>
              </thead>
              <tbody>
                {items.map((log) => (
                  <tr key={log.id} className="border-b border-[#1F2924] last:border-0 hover:bg-white/[0.02]" data-testid={`audit-row-${log.id}`}>
                    <td className="px-4 py-3 font-mono text-xs text-[#94A3B8]">{new Date(log.created_at).toLocaleString()}</td>
                    <td className="px-4 py-3">{log.user_name || "—"}</td>
                    <td className="px-4 py-3">
                      <span className="text-xs px-2 py-0.5 rounded-full bg-[#10B981]/10 text-[#10B981] font-mono uppercase tracking-widest">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#94A3B8]">{log.entity_type}</td>
                    <td className="px-4 py-3 text-[#64748B] text-xs">{log.details || "—"}</td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr><td colSpan="5" className="px-4 py-12 text-center text-[#64748B]">No audit entries</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
