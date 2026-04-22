import React, { useState } from "react";
import { Loader2, User as UserIcon } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { ROLE_COLORS, ROLE_LABELS } from "@/lib/constants";
import { toast } from "sonner";

export default function Profile() {
  const { user, refresh } = useAuth();
  const [form, setForm] = useState({
    full_name: user?.full_name || "",
    job_title: user?.job_title || "",
  });
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.patch("/auth/profile", form);
      await refresh();
      toast.success("Profile updated");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed");
    } finally {
      setBusy(false);
    }
  };

  if (!user) return null;

  return (
    <div className="space-y-6 max-w-2xl" data-testid="profile-page">
      <div>
        <div className="overline">Account</div>
        <h2 className="font-display text-2xl sm:text-3xl tracking-tight">Profile</h2>
      </div>

      <div className="finora-card p-6">
        <div className="flex items-center gap-4 mb-6">
          <div className="w-16 h-16 rounded-full bg-[#10B981]/10 border border-[#10B981]/30 flex items-center justify-center text-[#10B981] text-xl font-semibold">
            {(user.full_name || "U").split(" ").map((n) => n[0]).slice(0, 2).join("")}
          </div>
          <div>
            <div className="font-display text-xl">{user.full_name}</div>
            <div className="text-sm text-[#94A3B8]">{user.email}</div>
            <div className={`text-xs font-mono uppercase tracking-widest mt-1 ${ROLE_COLORS[user.role]}`}>
              {ROLE_LABELS[user.role]}
            </div>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-xs font-mono uppercase tracking-widest text-[#94A3B8] mb-1.5">Full name</label>
            <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} data-testid="profile-name" className="finora-input w-full rounded-lg px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-mono uppercase tracking-widest text-[#94A3B8] mb-1.5">Job title</label>
            <input value={form.job_title} onChange={(e) => setForm({ ...form, job_title: e.target.value })} data-testid="profile-title" className="finora-input w-full rounded-lg px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-mono uppercase tracking-widest text-[#94A3B8] mb-1.5">Email (read-only)</label>
            <input disabled value={user.email} className="finora-input w-full rounded-lg px-3 py-2.5 text-sm opacity-60" />
          </div>
          <button type="submit" disabled={busy} data-testid="profile-save" className="flex items-center gap-2 bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] disabled:opacity-60 font-medium py-2.5 px-5 rounded-lg transition-colors">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Save changes
          </button>
        </form>
      </div>
    </div>
  );
}
