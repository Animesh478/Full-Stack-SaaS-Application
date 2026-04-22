import React from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, ArrowRightLeft, Wallet, Building2, Tags, Store,
  FileBarChart2, Sparkles, Users, Bell, Shield, User, CreditCard,
  LogOut, ChevronRight, Leaf, Briefcase
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import AiAssistant from "@/components/ai/AiAssistant";
import TopBar from "@/components/layout/TopBar";

const NAV = [
  { to: "/app/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/app/transactions", label: "Transactions", icon: ArrowRightLeft },
  { to: "/app/budgets", label: "Budgets", icon: Wallet },
  { to: "/app/cost-centers", label: "Cost Centers", icon: Building2 },
  { to: "/app/categories", label: "Categories", icon: Tags },
  { to: "/app/vendors", label: "Vendors", icon: Store },
  { to: "/app/reports", label: "Reports", icon: FileBarChart2 },
  { to: "/app/ai", label: "AI Assistant", icon: Sparkles, highlight: true },
  { to: "/app/team", label: "Team", icon: Users },
  { to: "/app/organization", label: "Organization", icon: Briefcase },
  { to: "/app/notifications", label: "Notifications", icon: Bell },
  { to: "/app/audit-logs", label: "Audit Logs", icon: Shield },
];

export default function DashboardLayout() {
  const { user, org, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex bg-[#090C0A] text-[#F8FAFC]" data-testid="dashboard-layout">
      {/* Sidebar */}
      <aside className="hidden lg:flex w-64 flex-col border-r border-[#1F2924] bg-[#0b100d] sticky top-0 h-screen">
        <div className="px-5 py-5 flex items-center gap-2 border-b border-[#1F2924]">
          <div className="w-8 h-8 rounded-lg bg-[#10B981] flex items-center justify-center">
            <Leaf className="w-4 h-4 text-[#090C0A]" />
          </div>
          <div>
            <div className="font-display text-lg font-semibold tracking-tight">Finora</div>
            <div className="overline">{org?.name || "Organization"}</div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              data-testid={`nav-${item.label.toLowerCase().replace(/\s+/g, "-")}`}
              className={({ isActive }) =>
                `group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-[background,color] duration-200 ${
                  isActive
                    ? "bg-[#10B981]/10 text-[#10B981]"
                    : "text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5"
                }`
              }
            >
              <item.icon className="w-4 h-4" />
              <span className="flex-1">{item.label}</span>
              {item.highlight && (
                <span className="text-[10px] font-mono uppercase tracking-widest text-[#10B981]">
                  AI
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-[#1F2924]">
          <button
            onClick={() => navigate("/app/billing")}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5"
            data-testid="nav-billing"
          >
            <CreditCard className="w-4 h-4" />
            <span className="flex-1 text-left">Billing</span>
            <span className={`text-[10px] font-mono uppercase tracking-widest ${org?.plan === "pro" ? "text-[#10B981]" : "text-[#64748B]"}`}>
              {org?.plan || "free"}
            </span>
          </button>
          <button
            onClick={() => navigate("/app/profile")}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5"
            data-testid="nav-profile"
          >
            <User className="w-4 h-4" />
            <span className="flex-1 text-left">{user?.full_name || "Profile"}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            onClick={logout}
            data-testid="logout-button"
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#94A3B8] hover:text-red-400 hover:bg-red-500/5"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar />
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-[1400px] mx-auto p-6 lg:p-8">
            <Outlet />
          </div>
        </main>
      </div>

      <AiAssistant />
    </div>
  );
}
