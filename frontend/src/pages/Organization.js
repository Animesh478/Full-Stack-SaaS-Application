import React, { useEffect, useState } from "react";
import { Loader2, Save, Building, Mail, Phone, Globe, Hash, MapPin, Users, Receipt } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

const INDUSTRIES = [
  "Technology", "SaaS", "E-commerce", "Financial Services", "Healthcare",
  "Education", "Retail", "Manufacturing", "Professional Services",
  "Media & Entertainment", "Real Estate", "Non-profit", "Other",
];

export default function Organization() {
  const { user, refresh } = useAuth();
  const [org, setOrg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({});
  const isAdmin = user?.role === "org_admin";

  const load = async () => {
    setLoading(true);
    const r = await api.get("/organization");
    setOrg(r.data);
    setForm({
      name: r.data.name || "",
      industry: r.data.industry || "",
      address: r.data.address || "",
      city: r.data.city || "",
      country: r.data.country || "",
      tax_id: r.data.tax_id || "",
      email_domain: r.data.email_domain || "",
      phone: r.data.phone || "",
      website: r.data.website || "",
    });
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch("/organization", form);
      toast.success("Organization updated");
      await load();
      await refresh();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading || !org) {
    return <div className="py-12 flex items-center justify-center text-[#94A3B8]"><Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading…</div>;
  }

  return (
    <div className="space-y-6" data-testid="organization-page">
      <div>
        <div className="overline">Workspace</div>
        <h2 className="font-display text-2xl sm:text-3xl tracking-tight">Organization</h2>
        <p className="text-sm text-[#94A3B8] mt-1">Manage company details, tax information and workspace settings.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="finora-card p-5">
          <div className="flex items-center gap-2 mb-1">
            <Users className="w-4 h-4 text-[#10B981]" /> <span className="overline">Members</span>
          </div>
          <div className="font-display text-2xl">{org.stats?.members ?? 0}</div>
        </div>
        <div className="finora-card p-5">
          <div className="flex items-center gap-2 mb-1">
            <Building className="w-4 h-4 text-[#10B981]" /> <span className="overline">Cost Centers</span>
          </div>
          <div className="font-display text-2xl">{org.stats?.cost_centers ?? 0}</div>
        </div>
        <div className="finora-card p-5">
          <div className="flex items-center gap-2 mb-1">
            <Receipt className="w-4 h-4 text-[#10B981]" /> <span className="overline">Transactions</span>
          </div>
          <div className="font-display text-2xl">{(org.stats?.transactions ?? 0).toLocaleString()}</div>
        </div>
      </div>

      <div className="finora-card p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 flex items-center justify-center text-[#10B981]">
            <Building className="w-6 h-6" />
          </div>
          <div>
            <div className="font-display text-xl">{org.name}</div>
            <div className="text-xs font-mono uppercase tracking-widest text-[#64748B]">
              Plan · <span className={org.plan === "pro" ? "text-[#10B981]" : "text-[#F59E0B]"}>{org.plan}</span>
            </div>
          </div>
        </div>

        <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Field label="Company name" icon={Building}>
            <input required disabled={!isAdmin} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="org-name" className="finora-input w-full rounded-lg px-3 py-2.5 text-sm disabled:opacity-60" />
          </Field>
          <Field label="Industry">
            <select disabled={!isAdmin} value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} data-testid="org-industry" className="finora-input w-full rounded-lg px-3 py-2.5 text-sm disabled:opacity-60">
              <option value="">Select industry…</option>
              {INDUSTRIES.map((i) => <option key={i} value={i}>{i}</option>)}
            </select>
          </Field>
          <Field label="TAX / VAT / GST Number" icon={Hash}>
            <input disabled={!isAdmin} value={form.tax_id} onChange={(e) => setForm({ ...form, tax_id: e.target.value })} data-testid="org-tax" className="finora-input w-full rounded-lg px-3 py-2.5 text-sm font-mono disabled:opacity-60" placeholder="e.g. 29AAAAA0000A1Z5" />
          </Field>
          <Field label="Email domain" icon={Mail}>
            <input disabled={!isAdmin} value={form.email_domain} onChange={(e) => setForm({ ...form, email_domain: e.target.value })} data-testid="org-domain" className="finora-input w-full rounded-lg px-3 py-2.5 text-sm disabled:opacity-60" placeholder="acme.com" />
          </Field>
          <Field label="Phone" icon={Phone}>
            <input disabled={!isAdmin} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} data-testid="org-phone" className="finora-input w-full rounded-lg px-3 py-2.5 text-sm disabled:opacity-60" placeholder="+1 555 123 4567" />
          </Field>
          <Field label="Website" icon={Globe}>
            <input disabled={!isAdmin} value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} data-testid="org-website" className="finora-input w-full rounded-lg px-3 py-2.5 text-sm disabled:opacity-60" placeholder="https://acme.com" />
          </Field>
          <Field label="Address" icon={MapPin} className="md:col-span-2">
            <input disabled={!isAdmin} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} data-testid="org-address" className="finora-input w-full rounded-lg px-3 py-2.5 text-sm disabled:opacity-60" placeholder="Street, line 2" />
          </Field>
          <Field label="City">
            <input disabled={!isAdmin} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} data-testid="org-city" className="finora-input w-full rounded-lg px-3 py-2.5 text-sm disabled:opacity-60" />
          </Field>
          <Field label="Country">
            <input disabled={!isAdmin} value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} data-testid="org-country" className="finora-input w-full rounded-lg px-3 py-2.5 text-sm disabled:opacity-60" />
          </Field>

          <div className="md:col-span-2 flex items-center justify-between pt-3 border-t border-[#1F2924]">
            <div className="text-xs text-[#64748B]">
              {isAdmin ? "Only Org Admins can edit these settings." : "You have read-only access to organization settings."}
            </div>
            {isAdmin && (
              <button
                type="submit"
                disabled={saving}
                data-testid="org-save"
                className="flex items-center gap-2 bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] disabled:opacity-60 font-medium py-2.5 px-5 rounded-lg transition-colors"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save changes
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

function Field({ label, icon: Icon, children, className = "" }) {
  return (
    <div className={className}>
      <label className="overline block mb-1.5 flex items-center gap-1.5">
        {Icon && <Icon className="w-3 h-3 text-[#64748B]" />} <span>{label}</span>
      </label>
      {children}
    </div>
  );
}
