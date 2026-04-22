import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Leaf, Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await login(email, password);
      toast.success("Welcome back");
      navigate("/app/dashboard");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Login failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090C0A] flex items-center justify-center px-6">
      <div className="w-full max-w-md">
        <Link to="/" className="flex items-center gap-2 mb-10 justify-center">
          <div className="w-9 h-9 rounded-lg bg-[#10B981] flex items-center justify-center">
            <Leaf className="w-5 h-5 text-[#090C0A]" />
          </div>
          <span className="font-display text-xl font-semibold tracking-tight">Finora</span>
        </Link>

        <div className="finora-card p-8">
          <div className="mb-6">
            <div className="overline mb-2">Sign in</div>
            <h1 className="font-display text-2xl tracking-tight">Welcome back</h1>
            <p className="text-sm text-[#94A3B8] mt-1">Access your financial command center.</p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="block text-xs font-mono uppercase tracking-widest text-[#94A3B8] mb-1.5">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                data-testid="login-email"
                className="finora-input w-full rounded-lg px-3 py-2.5 text-sm"
                placeholder="you@company.com"
              />
            </div>
            <div>
              <label className="block text-xs font-mono uppercase tracking-widest text-[#94A3B8] mb-1.5">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                data-testid="login-password"
                className="finora-input w-full rounded-lg px-3 py-2.5 text-sm"
                placeholder="••••••••"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              data-testid="login-submit"
              className="w-full flex items-center justify-center gap-2 bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] disabled:opacity-60 font-medium py-2.5 rounded-lg transition-colors"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <div className="flex items-center justify-between mt-5 text-xs">
            <Link to="/forgot-password" data-testid="login-forgot-link" className="text-[#94A3B8] hover:text-[#10B981]">
              Forgot password?
            </Link>
            <Link to="/signup" data-testid="login-signup-link" className="text-[#94A3B8] hover:text-[#10B981]">
              Create an account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
