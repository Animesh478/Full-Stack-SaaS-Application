import React, { useEffect, useState } from "react";
import { Loader2, Bell, AlertTriangle, TrendingUp, CreditCard, Info, CheckCheck } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";

const ICONS = {
  budget: AlertTriangle,
  spike: TrendingUp,
  subscription: CreditCard,
  info: Info,
};

const COLORS = {
  budget: "text-[#EF4444] bg-[#EF4444]/10 border-[#EF4444]/30",
  spike: "text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/30",
  subscription: "text-[#A855F7] bg-[#A855F7]/10 border-[#A855F7]/30",
  info: "text-[#10B981] bg-[#10B981]/10 border-[#10B981]/30",
};

export default function Notifications() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const r = await api.get("/notifications");
    setItems(r.data);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const markRead = async (id) => {
    await api.post(`/notifications/${id}/read`);
    load();
  };
  const markAll = async () => {
    await api.post("/notifications/mark-all-read");
    toast.success("All notifications marked read");
    load();
  };

  const unread = items.filter((n) => !n.read).length;

  return (
    <div className="space-y-6" data-testid="notifications-page">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="overline">Alerts</div>
          <h2 className="font-display text-2xl sm:text-3xl tracking-tight">Notifications</h2>
          <p className="text-sm text-[#94A3B8] mt-1">{unread} unread</p>
        </div>
        {unread > 0 && (
          <button onClick={markAll} data-testid="notif-mark-all" className="flex items-center gap-2 border border-[#1F2924] hover:border-[#10B981] px-3 py-2 rounded-lg text-sm">
            <CheckCheck className="w-4 h-4" /> Mark all read
          </button>
        )}
      </div>

      <div className="space-y-2">
        {loading ? (
          <div className="py-12 flex items-center justify-center text-[#94A3B8]"><Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading…</div>
        ) : items.length === 0 ? (
          <div className="finora-card p-12 text-center text-[#64748B]">
            <Bell className="w-10 h-10 mx-auto mb-3 opacity-50" />
            No notifications yet
          </div>
        ) : items.map((n) => {
          const Icon = ICONS[n.type] || Info;
          return (
            <div key={n.id} className={`finora-card p-4 flex items-start gap-3 ${!n.read ? "border-l-4 border-l-[#10B981]" : ""}`} data-testid={`notif-${n.id}`}>
              <div className={`w-9 h-9 rounded-lg border flex items-center justify-center flex-shrink-0 ${COLORS[n.type]}`}>
                <Icon className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <div className="font-medium text-sm">{n.title}</div>
                  {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />}
                </div>
                <p className="text-sm text-[#94A3B8] mt-0.5">{n.message}</p>
                <div className="text-xs text-[#64748B] font-mono mt-1">{new Date(n.created_at).toLocaleString()}</div>
              </div>
              {!n.read && (
                <button onClick={() => markRead(n.id)} data-testid={`notif-read-${n.id}`} className="text-xs text-[#94A3B8] hover:text-[#10B981]">
                  Mark read
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
