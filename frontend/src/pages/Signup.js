import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Leaf, Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

export default function Signup() {
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    organization_name: "",
  });
  const [busy, setBusy] = useState(false);
  const { signup } = useAuth();
  const navigate = useNavigate();

  const update = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await signup(form);
      toast.success("Organization created · demo data seeded");
      navigate("/app/dashboard");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Signup failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090C0A] flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-md">
        <Link to="/" className="flex items-center gap-2 mb-10 justify-center">
          <div className="w-9 h-9 rounded-lg bg-[#10B981] flex items-center justify-center">
            <Leaf className="w-5 h-5 text-[#090C0A]" />
          </div>
          <span className="font-display text-xl font-semibold tracking-tight">Finora</span>
        </Link>

        <div className="finora-card p-8">
          <div className="mb-6">
            <div className="overline mb-2">Create account</div>
            <h1 className="font-display text-2xl tracking-tight">Start your organization</h1>
            <p className="text-sm text-[#94A3B8] mt-1">We'll seed realistic demo data so you can explore every feature.</p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="block text-xs font-mono uppercase tracking-widest text-[#94A3B8] mb-1.5">Full name</label>
              <input required value={form.full_name} onChange={update("full_name")} data-testid="signup-fullname" className="finora-input w-full rounded-lg px-3 py-2.5 text-sm" placeholder="Sarah Chen" />
            </div>
            <div>
              <label className="block text-xs font-mono uppercase tracking-widest text-[#94A3B8] mb-1.5">Company / Organization</label>
              <input required value={form.organization_name} onChange={update("organization_name")} data-testid="signup-org" className="finora-input w-full rounded-lg px-3 py-2.5 text-sm" placeholder="Acme Studios" />
            </div>
            <div>
              <label className="block text-xs font-mono uppercase tracking-widest text-[#94A3B8] mb-1.5">Work email</label>
              <input type="email" required value={form.email} onChange={update("email")} data-testid="signup-email" className="finora-input w-full rounded-lg px-3 py-2.5 text-sm" placeholder="sarah@acme.com" />
            </div>
            <div>
              <label className="block text-xs font-mono uppercase tracking-widest text-[#94A3B8] mb-1.5">Password</label>
              <input type="password" required minLength={6} value={form.password} onChange={update("password")} data-testid="signup-password" className="finora-input w-full rounded-lg px-3 py-2.5 text-sm" placeholder="At least 6 characters" />
            </div>
            <button
              type="submit"
              disabled={busy}
              data-testid="signup-submit"
              className="w-full flex items-center justify-center gap-2 bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] disabled:opacity-60 font-medium py-2.5 rounded-lg transition-colors"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {busy ? "Setting up…" : "Create account"}
            </button>
          </form>

          <div className="mt-5 text-xs text-center text-[#94A3B8]">
            Already have an account?{" "}
            <Link to="/login" className="text-[#10B981] hover:underline" data-testid="signup-login-link">Sign in</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
