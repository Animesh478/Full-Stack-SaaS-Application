import React, { useState } from "react";
import { CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

export default function Billing() {
  const { org, refresh } = useAuth();
  const [busy, setBusy] = useState(false);
  const isPro = org?.plan === "pro";

  const toggle = async () => {
    setBusy(true);
    try {
      if (isPro) {
        await api.post("/billing/downgrade");
        toast.success("Downgraded to Free plan");
      } else {
        await api.post("/billing/upgrade");
        toast.success("Upgraded to Pro! All features unlocked.");
      }
      await refresh();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const plans = [
    {
      key: "free",
      name: "Free",
      price: "$0",
      desc: "For solo founders getting started.",
      features: ["Up to 3 users", "Dashboards & transactions", "Basic categories & budgets", "CSV export"],
      cta: "Current plan",
    },
    {
      key: "pro",
      name: "Pro",
      price: "$29",
      period: "/ mo",
      desc: "For teams that need AI & analytics.",
      features: ["Unlimited members", "AI Assistant (Gemini 3 Pro)", "Advanced analytics", "PDF export", "Audit logs & priority support"],
      cta: "Upgrade now",
    },
  ];

  return (
    <div className="space-y-6" data-testid="billing-page">
      <div>
        <div className="overline">Subscription</div>
        <h2 className="font-display text-2xl sm:text-3xl tracking-tight">Billing & Plans</h2>
        <p className="text-sm text-[#94A3B8] mt-1">
          You are currently on the <span className={`font-mono uppercase tracking-widest ${isPro ? "text-[#10B981]" : "text-[#F59E0B]"}`}>{org?.plan}</span> plan.
          <span className="ml-2 text-xs text-[#64748B]">(Payments mocked — no real billing in this demo.)</span>
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {plans.map((p) => {
          const isCurrent = org?.plan === p.key;
          const highlight = p.key === "pro";
          return (
            <div
              key={p.key}
              className={`relative rounded-2xl border p-8 transition-[transform,border-color] ${
                highlight
                  ? "border-[#10B981]/50 bg-gradient-to-b from-[#10B981]/5 to-transparent"
                  : "border-[#1F2924] bg-[#111814]"
              } ${isCurrent ? "finora-glow" : ""}`}
              data-testid={`plan-${p.key}`}
            >
              {highlight && (
                <div className="absolute -top-3 left-6 px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-widest bg-[#10B981] text-[#090C0A]">
                  <Sparkles className="inline w-3 h-3 mr-1" /> AI unlocked
                </div>
              )}
              <div className="flex items-center justify-between mb-2">
                <div className="font-display text-lg">{p.name}</div>
                {isCurrent && <span className="text-[10px] font-mono uppercase tracking-widest text-[#10B981]">Current</span>}
              </div>
              <div className="flex items-end gap-1 mb-3">
                <div className="font-display text-4xl tracking-tight">{p.price}</div>
                {p.period && <div className="text-sm text-[#94A3B8] mb-1.5">{p.period}</div>}
              </div>
              <p className="text-sm text-[#94A3B8] mb-6">{p.desc}</p>
              <ul className="space-y-2 mb-8">
                {p.features.map((f) => (
                  <li key={f} className="flex items-center gap-2 text-sm">
                    <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              {isCurrent ? (
                p.key === "pro" ? (
                  <button onClick={toggle} disabled={busy} data-testid="plan-downgrade" className="w-full border border-[#1F2924] hover:border-[#EF4444] text-[#94A3B8] hover:text-[#EF4444] py-2.5 rounded-lg text-sm">
                    {busy && <Loader2 className="inline w-4 h-4 animate-spin mr-2" />} Downgrade to Free
                  </button>
                ) : (
                  <div className="w-full text-center py-2.5 rounded-lg text-sm text-[#64748B] border border-[#1F2924]">
                    You're on this plan
                  </div>
                )
              ) : (
                <button
                  onClick={toggle}
                  disabled={busy}
                  data-testid={p.key === "pro" ? "plan-upgrade" : "plan-downgrade"}
                  className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium ${
                    highlight ? "bg-[#10B981] text-[#090C0A] hover:bg-[#34D399]" : "border border-[#1F2924] hover:border-[#10B981]"
                  }`}
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />} {p.cta}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
