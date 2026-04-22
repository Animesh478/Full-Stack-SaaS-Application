import React from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, Sparkles, ShieldCheck, LineChart, Users, Wallet,
  Leaf, CheckCircle2, Zap, Hexagon, Triangle, Circle, Square
} from "lucide-react";

const FEATURES = [
  { icon: LineChart, title: "Real-time Dashboards", desc: "Monitor income, expenses, net balance and budget utilization with live KPIs and rich charts." },
  { icon: Sparkles, title: "AI Financial Intelligence", desc: "Ask questions in plain English. Gemini 3 Pro analyzes trends, anomalies and optimization opportunities." },
  { icon: Wallet, title: "Cost Center Budgets", desc: "Define budgets per department. Get instant alerts when thresholds approach or break." },
  { icon: ShieldCheck, title: "Role-based Access", desc: "Six roles: Org Admin, Auditor, Viewer, Expense/Income/Accounts Manager — with audit logs for compliance." },
  { icon: Users, title: "Multi-member Teams", desc: "Invite teammates, approve categories, and collaborate on a single source of financial truth." },
  { icon: Zap, title: "Actionable Alerts", desc: "Budget breaches, spending spikes and subscription events surface proactively in-app." },
];

const SPONSORS = [Hexagon, Triangle, Circle, Square, Hexagon, Circle];

export default function Landing() {
  return (
    <div className="min-h-screen bg-[#090C0A] text-[#F8FAFC] relative overflow-x-hidden">
      {/* Nav */}
      <header className="sticky top-0 z-40 bg-[#090C0A]/70 backdrop-blur-xl border-b border-[#F8FAFC]/5">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#10B981] flex items-center justify-center">
              <Leaf className="w-4 h-4 text-[#090C0A]" />
            </div>
            <div>
              <div className="font-display text-lg font-semibold tracking-tight">Finora</div>
            </div>
          </Link>
          <nav className="hidden md:flex items-center gap-8 text-sm text-[#94A3B8]">
            <a href="#features" className="hover:text-[#F8FAFC] transition-colors">Features</a>
            <a href="#ai" className="hover:text-[#F8FAFC] transition-colors">AI Assistant</a>
            <a href="#pricing" className="hover:text-[#F8FAFC] transition-colors">Pricing</a>
          </nav>
          <div className="flex items-center gap-3">
            <Link to="/login" data-testid="nav-login" className="text-sm text-[#94A3B8] hover:text-[#F8FAFC] px-3 py-1.5">
              Sign in
            </Link>
            <Link
              to="/signup"
              data-testid="nav-signup"
              className="text-sm bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] px-4 py-2 rounded-lg font-medium transition-colors"
            >
              Start free
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative">
        <div className="max-w-7xl mx-auto px-6 pt-20 pb-24 grid lg:grid-cols-2 gap-12 items-center">
          <div className="fade-in-up">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/5 text-xs font-mono uppercase tracking-widest text-[#10B981] mb-6">
              <Sparkles className="w-3 h-3" />
              <span>AI-powered financial intelligence</span>
            </div>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-light tracking-tight leading-[1.05] mb-6">
              Enterprise-grade <br />
              <span className="text-[#10B981]">financial clarity</span> <br />
              for small businesses.
            </h1>
            <p className="text-[#94A3B8] text-lg leading-relaxed max-w-xl mb-8">
              Finora replaces spreadsheets with a modern fintech platform.
              Track expenses, manage budgets, and let AI analyze every dollar —
              from cost centers to category trends.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/signup"
                data-testid="hero-cta-signup"
                className="inline-flex items-center gap-2 bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] px-5 py-3 rounded-lg font-medium transition-colors"
              >
                Start for free <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                data-testid="hero-cta-login"
                className="inline-flex items-center gap-2 border border-[#1F2924] bg-transparent text-[#F8FAFC] hover:border-[#10B981] px-5 py-3 rounded-lg font-medium transition-colors"
              >
                See live demo
              </Link>
            </div>
            <div className="mt-6 flex items-center gap-4 text-xs text-[#64748B]">
              <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" /> No credit card</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" /> 60s setup</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" /> Instant insights</span>
            </div>
          </div>

          <div className="relative fade-in-up delay-2">
            <div className="absolute -inset-6 bg-[#10B981]/10 blur-3xl rounded-full" />
            <img
              src="https://static.prod-images.emergentagent.com/jobs/c38baac5-bc9f-4b87-a411-936aa2ba33ad/images/4b812e143aeafd05ce47413b077295ebeb6e7011c9d3b1a288a60645224fa150.png"
              alt="Finora financial intelligence"
              className="relative rounded-2xl border border-[#1F2924] w-full"
            />
          </div>
        </div>

        {/* Sponsors row */}
        <div className="max-w-7xl mx-auto px-6 pb-10 border-y border-[#1F2924] py-10">
          <div className="overline text-center mb-6">Trusted by modern teams</div>
          <div className="flex items-center justify-center gap-10 opacity-70">
            {SPONSORS.map((Ic, i) => (
              <div key={i} className="flex items-center gap-2 text-[#94A3B8]">
                <Ic className="w-5 h-5" />
                <span className="font-display text-sm">{["Vertex", "Orbit", "Ring", "Quad", "Nova", "Loop"][i]}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="max-w-7xl mx-auto px-6 py-20">
        <div className="mb-12 max-w-2xl">
          <div className="overline mb-3">Features</div>
          <h2 className="font-display text-3xl sm:text-4xl tracking-tight mb-4">
            The complete OS for company finances.
          </h2>
          <p className="text-[#94A3B8] text-base leading-relaxed">
            Built for MSMEs that need enterprise-grade control without the enterprise price tag.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map((f, i) => (
            <div
              key={f.title}
              className={`finora-card p-6 fade-in-up delay-${(i % 5) + 1}`}
            >
              <div className="w-10 h-10 rounded-lg bg-[#10B981]/10 border border-[#10B981]/20 flex items-center justify-center mb-4">
                <f.icon className="w-5 h-5 text-[#10B981]" />
              </div>
              <h3 className="font-display text-lg font-medium mb-2">{f.title}</h3>
              <p className="text-sm text-[#94A3B8] leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* AI panel */}
      <section id="ai" className="max-w-7xl mx-auto px-6 py-20 grid lg:grid-cols-2 gap-12 items-center">
        <div className="relative">
          <div className="absolute -inset-8 bg-[#10B981]/10 blur-3xl rounded-full" />
          <img
            src="https://static.prod-images.emergentagent.com/jobs/c38baac5-bc9f-4b87-a411-936aa2ba33ad/images/8b2fb34e389c3e22ab76d188040b37acb8366b6bff2c2b9598775cf9c7264083.png"
            alt="Finora AI assistant"
            className="relative rounded-2xl border border-[#1F2924] w-full"
          />
        </div>
        <div>
          <div className="overline mb-3">AI Assistant · Powered by Gemini 3 Pro</div>
          <h2 className="font-display text-3xl sm:text-4xl tracking-tight mb-4">
            Ask your finances anything.
          </h2>
          <p className="text-[#94A3B8] text-base leading-relaxed mb-6">
            Finora AI reads your real-time ledger and answers CFO-grade questions —
            budget drivers, anomalies, optimization strategies — with concrete numbers.
          </p>
          <div className="space-y-3">
            {[
              "Why did expenses increase this month?",
              "Which cost center is overspending?",
              "How can I reduce expenses next quarter?",
            ].map((q) => (
              <div key={q} className="flex items-center gap-3 px-4 py-3 rounded-lg border border-[#1F2924] bg-[#111814]">
                <Sparkles className="w-4 h-4 text-[#10B981]" />
                <span className="text-sm">{q}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="max-w-5xl mx-auto px-6 py-20">
        <div className="mb-12 text-center">
          <div className="overline mb-3">Pricing</div>
          <h2 className="font-display text-3xl sm:text-4xl tracking-tight">Simple, transparent plans.</h2>
        </div>
        <div className="grid md:grid-cols-2 gap-6">
          {[
            { name: "Free", price: "$0", desc: "For solo founders getting started.", features: ["Up to 3 users", "Basic dashboards", "Category & budgets", "CSV export"], cta: "Start free", highlight: false },
            { name: "Pro", price: "$29", period: "/ mo", desc: "For teams that need AI & analytics.", features: ["Unlimited members", "AI Assistant (Gemini 3 Pro)", "Advanced analytics", "PDF export", "Audit logs & priority support"], cta: "Upgrade to Pro", highlight: true },
          ].map((p) => (
            <div
              key={p.name}
              className={`relative rounded-2xl border p-8 transition-[transform,border-color] duration-200 hover:-translate-y-1 ${
                p.highlight
                  ? "border-[#10B981]/50 bg-gradient-to-b from-[#10B981]/5 to-transparent finora-glow"
                  : "border-[#1F2924] bg-[#111814]"
              }`}
            >
              {p.highlight && (
                <div className="absolute -top-3 left-6 px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-widest bg-[#10B981] text-[#090C0A]">
                  Most popular
                </div>
              )}
              <div className="font-display text-lg mb-1">{p.name}</div>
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
              <Link
                to="/signup"
                data-testid={`pricing-cta-${p.name.toLowerCase()}`}
                className={`block text-center py-2.5 rounded-lg font-medium transition-colors ${
                  p.highlight
                    ? "bg-[#10B981] text-[#090C0A] hover:bg-[#34D399]"
                    : "border border-[#1F2924] text-[#F8FAFC] hover:border-[#10B981]"
                }`}
              >
                {p.cta}
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#1F2924] mt-10">
        <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#10B981] flex items-center justify-center">
              <Leaf className="w-3.5 h-3.5 text-[#090C0A]" />
            </div>
            <span className="font-display font-medium">Finora</span>
            <span className="overline ml-3">© 2026 · Financial intelligence</span>
          </div>
          <div className="flex items-center gap-6 text-xs text-[#64748B]">
            <a href="#features" className="hover:text-[#F8FAFC]">Features</a>
            <a href="#pricing" className="hover:text-[#F8FAFC]">Pricing</a>
            <Link to="/login" className="hover:text-[#F8FAFC]">Sign in</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
