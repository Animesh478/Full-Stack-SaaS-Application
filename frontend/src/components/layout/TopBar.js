import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bell, Search } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { ROLE_COLORS, ROLE_LABELS } from "@/lib/constants";

export default function TopBar() {
  const { user, org } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const r = await api.get("/notifications");
        if (active) setUnread(r.data.filter((n) => !n.read).length);
      } catch {}
    };
    load();
    const id = setInterval(load, 30000);
    return () => { active = false; clearInterval(id); };
  }, [location.pathname]);

  const title = (() => {
    const p = location.pathname.split("/").pop();
    if (!p || p === "app" || p === "dashboard") return "Overview";
    return p.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  })();

  return (
    <header className="sticky top-0 z-30 bg-[#090C0A]/70 backdrop-blur-xl border-b border-[#F8FAFC]/5">
      <div className="max-w-[1400px] mx-auto px-6 lg:px-8 h-16 flex items-center gap-4">
        <div className="flex-1 min-w-0">
          <div className="overline">{org?.name || "Workspace"}</div>
          <h1 className="font-display text-xl sm:text-2xl tracking-tight truncate" data-testid="page-title">
            {title}
          </h1>
        </div>

        <div className="hidden md:flex items-center gap-2 finora-input rounded-lg px-3 py-2 w-72">
          <Search className="w-4 h-4 text-[#64748B]" />
          <input
            type="text"
            placeholder="Search transactions, vendors…"
            className="bg-transparent outline-none text-sm w-full text-[#F8FAFC] placeholder:text-[#64748B]"
            data-testid="topbar-search"
          />
        </div>

        <button
          onClick={() => navigate("/app/notifications")}
          data-testid="topbar-notifications"
          className="relative p-2 rounded-lg hover:bg-white/5 text-[#94A3B8] hover:text-[#F8FAFC] transition-colors"
          aria-label="Notifications"
        >
          <Bell className="w-5 h-5" />
          {unread > 0 && (
            <span className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 text-[10px] font-mono font-bold rounded-full bg-[#10B981] text-[#090C0A] flex items-center justify-center">
              {unread}
            </span>
          )}
        </button>

        <div className="flex items-center gap-3 pl-3 border-l border-[#1F2924]">
          <div className="w-9 h-9 rounded-full bg-[#10B981]/10 border border-[#10B981]/30 flex items-center justify-center text-[#10B981] font-semibold text-sm">
            {(user?.full_name || "U").split(" ").map((n) => n[0]).slice(0, 2).join("")}
          </div>
          <div className="hidden sm:block min-w-0">
            <div className="text-sm font-medium truncate max-w-[140px]">{user?.full_name}</div>
            <div className={`text-[10px] font-mono uppercase tracking-widest ${ROLE_COLORS[user?.role] || "text-[#94A3B8]"}`}>
              {ROLE_LABELS[user?.role] || user?.role}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
