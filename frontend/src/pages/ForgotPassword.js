import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Leaf, Loader2, CheckCircle2 } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [stage, setStage] = useState("request");
  const [busy, setBusy] = useState(false);
  const [demoToken, setDemoToken] = useState("");

  const requestToken = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.post("/auth/forgot-password", { email });
      if (r.data?.reset_token) {
        setDemoToken(r.data.reset_token);
        setResetToken(r.data.reset_token);
      }
      setStage("reset");
      toast.success("Reset token generated");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Request failed");
    } finally {
      setBusy(false);
    }
  };

  const resetPwd = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/auth/reset-password", { email, reset_token: resetToken, new_password: newPassword });
      setStage("done");
      toast.success("Password updated. Please sign in.");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Reset failed");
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
          {stage === "request" && (
            <>
              <div className="mb-6">
                <div className="overline mb-2">Password Reset</div>
                <h1 className="font-display text-2xl tracking-tight">Forgot your password?</h1>
                <p className="text-sm text-[#94A3B8] mt-1">Enter your email to receive a reset token.</p>
              </div>
              <form onSubmit={requestToken} className="space-y-4">
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid="forgot-email" className="finora-input w-full rounded-lg px-3 py-2.5 text-sm" placeholder="you@company.com" />
                <button type="submit" disabled={busy} data-testid="forgot-submit" className="w-full flex items-center justify-center gap-2 bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] disabled:opacity-60 font-medium py-2.5 rounded-lg transition-colors">
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />} {busy ? "Sending…" : "Send reset token"}
                </button>
              </form>
            </>
          )}

          {stage === "reset" && (
            <>
              <div className="mb-6">
                <div className="overline mb-2">Reset Password</div>
                <h1 className="font-display text-2xl tracking-tight">Enter new password</h1>
                {demoToken && (
                  <p className="text-xs text-[#10B981] mt-2 font-mono break-all">
                    Demo token: {demoToken}
                  </p>
                )}
              </div>
              <form onSubmit={resetPwd} className="space-y-4">
                <input required value={resetToken} onChange={(e) => setResetToken(e.target.value)} data-testid="reset-token" className="finora-input w-full rounded-lg px-3 py-2.5 text-sm font-mono" placeholder="Reset token" />
                <input type="password" required minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} data-testid="reset-password" className="finora-input w-full rounded-lg px-3 py-2.5 text-sm" placeholder="New password" />
                <button type="submit" disabled={busy} data-testid="reset-submit" className="w-full flex items-center justify-center gap-2 bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] disabled:opacity-60 font-medium py-2.5 rounded-lg transition-colors">
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />} Update password
                </button>
              </form>
            </>
          )}

          {stage === "done" && (
            <div className="text-center py-6">
              <CheckCircle2 className="w-12 h-12 text-[#10B981] mx-auto mb-4" />
              <h1 className="font-display text-2xl tracking-tight mb-2">Password updated</h1>
              <p className="text-sm text-[#94A3B8] mb-6">You can now sign in with your new password.</p>
              <Link to="/login" className="inline-block bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] font-medium py-2.5 px-6 rounded-lg">
                Go to login
              </Link>
            </div>
          )}

          <div className="mt-5 text-xs text-center text-[#94A3B8]">
            <Link to="/login" className="text-[#10B981] hover:underline">Back to sign in</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
