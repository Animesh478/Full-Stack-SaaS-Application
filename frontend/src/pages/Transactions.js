import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus, Trash2, Filter, X, Loader2, TrendingUp, TrendingDown,
  Upload, FileText, Image as ImageIcon, Paperclip, Eye, Download
} from "lucide-react";
import { api, API_BASE, formatMoney } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { PAYMENT_METHODS } from "@/lib/constants";
import { toast } from "sonner";

const ROLE_CAN_EXPENSE = ["org_admin", "expense_manager", "accounts_manager"];
const ROLE_CAN_INCOME = ["org_admin", "income_manager", "accounts_manager"];

const RECURRING_INTERVALS = [
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
];

export default function Transactions() {
  const { user } = useAuth();
  const [txs, setTxs] = useState([]);
  const [categories, setCategories] = useState([]);
  const [costCenters, setCostCenters] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [previewFileId, setPreviewFileId] = useState(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState(null);
  const [previewMeta, setPreviewMeta] = useState(null);
  const fileInputRef = useRef(null);
  const csvInputRef = useRef(null);

  const [filters, setFilters] = useState({
    type: "", category_id: "", cost_center_id: "", payment_method: "", date_from: "", date_to: "",
  });

  const emptyForm = {
    type: "expense",
    amount: "",
    date: new Date().toISOString().slice(0, 10),
    category_id: "",
    cost_center_id: "",
    vendor_id: "",
    payment_method: "bank_transfer",
    note: "",
    recurring: false,
    recurring_interval: "monthly",
    recurring_end_date: "",
    receipt_file_id: null,
    receipt_filename: null,
  };
  const [form, setForm] = useState(emptyForm);

  const load = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams(Object.entries(filters).filter(([_, v]) => v)).toString();
      const [t, c, cc, v] = await Promise.all([
        api.get(`/transactions?${q}`),
        api.get("/categories"),
        api.get("/cost-centers"),
        api.get("/vendors"),
      ]);
      setTxs(t.data);
      setCategories(c.data);
      setCostCenters(cc.data);
      setVendors(v.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  useEffect(() => {
    return () => { if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl); };
  }, [previewBlobUrl]);

  const applyFilters = () => load();
  const resetFilters = () => {
    setFilters({ type: "", category_id: "", cost_center_id: "", payment_method: "", date_from: "", date_to: "" });
    setTimeout(load, 0);
  };

  const filteredCats = useMemo(
    () => categories.filter((c) => c.type === form.type && c.status === "approved"),
    [categories, form.type]
  );

  const canCreate = (form.type === "expense" && ROLE_CAN_EXPENSE.includes(user?.role)) ||
    (form.type === "income" && ROLE_CAN_INCOME.includes(user?.role));

  const uploadReceipt = async (file) => {
    if (!file) return;
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"];
    if (!allowed.includes(file.type)) {
      toast.error("Only JPG, PNG, WEBP, GIF, or PDF files allowed");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Max 10 MB");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await api.post("/uploads/receipt", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setForm((f) => ({ ...f, receipt_file_id: r.data.id, receipt_filename: r.data.original_filename }));
      toast.success("Receipt attached");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const clearAttachedReceipt = () => {
    setForm((f) => ({ ...f, receipt_file_id: null, receipt_filename: null }));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!canCreate) { toast.error("You lack permission for this transaction type"); return; }
    setCreating(true);
    try {
      await api.post("/transactions", {
        ...form,
        amount: parseFloat(form.amount),
        recurring_end_date: form.recurring ? (form.recurring_end_date || null) : null,
        recurring_interval: form.recurring ? form.recurring_interval : null,
      });
      toast.success("Transaction added");
      setForm(emptyForm);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setShowForm(false);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed");
    } finally {
      setCreating(false);
    }
  };

  const remove = async (id) => {
    if (!window.confirm("Delete this transaction?")) return;
    try {
      await api.delete(`/transactions/${id}`);
      toast.success("Deleted");
      load();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed");
    }
  };

  const openReceiptPreview = async (fileId, filename) => {
    setPreviewFileId(fileId);
    setPreviewMeta({ filename });
    try {
      const token = localStorage.getItem("finora_token");
      const resp = await fetch(`${API_BASE}/files/${fileId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error("Failed");
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      setPreviewBlobUrl(url);
      setPreviewMeta({ filename, contentType: blob.type, url });
    } catch {
      toast.error("Could not load receipt");
      setPreviewFileId(null);
    }
  };

  const closePreview = () => {
    if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
    setPreviewBlobUrl(null);
    setPreviewFileId(null);
    setPreviewMeta(null);
  };

  const importCsv = async (file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      toast.error("Please select a .csv file");
      return;
    }
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await api.post("/transactions/import-csv", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const { inserted, skipped } = r.data;
      if (inserted > 0) {
        toast.success(`${inserted} transactions imported${skipped ? `, ${skipped} skipped` : ""}`);
      } else {
        toast.error("No rows imported. Check CSV format.");
      }
      load();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Import failed");
    } finally {
      setImporting(false);
      if (csvInputRef.current) csvInputRef.current.value = "";
    }
  };

  const totalIncome = txs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const totalExpense = txs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0);

  return (
    <div className="space-y-6" data-testid="transactions-page">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <div className="overline">Ledger</div>
          <h2 className="font-display text-2xl sm:text-3xl tracking-tight">Transactions</h2>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <input
            type="file"
            accept=".csv,text/csv"
            ref={csvInputRef}
            onChange={(e) => importCsv(e.target.files?.[0])}
            className="hidden"
            data-testid="csv-file-input"
          />
          <button
            onClick={() => csvInputRef.current?.click()}
            disabled={importing}
            data-testid="csv-import-btn"
            className="flex items-center gap-2 border border-[#1F2924] bg-transparent text-[#F8FAFC] hover:border-[#10B981] disabled:opacity-60 px-3 py-2 rounded-lg text-sm transition-colors"
          >
            {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} CSV Import
          </button>
          <button
            onClick={() => setShowFilters((s) => !s)}
            data-testid="transactions-toggle-filters"
            className="flex items-center gap-2 border border-[#1F2924] bg-transparent text-[#F8FAFC] hover:border-[#10B981] px-3 py-2 rounded-lg text-sm transition-colors"
          >
            <Filter className="w-4 h-4" /> Filters
          </button>
          <button
            onClick={() => setShowForm((s) => !s)}
            data-testid="transactions-new-btn"
            className="flex items-center gap-2 bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] px-3 py-2 rounded-lg text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" /> New transaction
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <div className="finora-card p-4">
          <div className="overline mb-1">Shown</div>
          <div className="font-display text-2xl">{txs.length}</div>
        </div>
        <div className="finora-card p-4">
          <div className="overline mb-1 flex items-center gap-1"><TrendingUp className="w-3 h-3 text-[#10B981]" /> Income</div>
          <div className="font-display text-2xl text-[#10B981]">{formatMoney(totalIncome)}</div>
        </div>
        <div className="finora-card p-4">
          <div className="overline mb-1 flex items-center gap-1"><TrendingDown className="w-3 h-3 text-[#F59E0B]" /> Expense</div>
          <div className="font-display text-2xl text-[#F59E0B]">{formatMoney(totalExpense)}</div>
        </div>
      </div>

      {showFilters && (
        <div className="finora-card p-4">
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            <select value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })} data-testid="filter-type" className="finora-input rounded-lg px-3 py-2 text-sm">
              <option value="">All types</option>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </select>
            <select value={filters.category_id} onChange={(e) => setFilters({ ...filters, category_id: e.target.value })} data-testid="filter-category" className="finora-input rounded-lg px-3 py-2 text-sm">
              <option value="">All categories</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={filters.cost_center_id} onChange={(e) => setFilters({ ...filters, cost_center_id: e.target.value })} data-testid="filter-costcenter" className="finora-input rounded-lg px-3 py-2 text-sm">
              <option value="">All cost centers</option>
              {costCenters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={filters.payment_method} onChange={(e) => setFilters({ ...filters, payment_method: e.target.value })} data-testid="filter-payment" className="finora-input rounded-lg px-3 py-2 text-sm">
              <option value="">All methods</option>
              {PAYMENT_METHODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
            <input type="date" value={filters.date_from} onChange={(e) => setFilters({ ...filters, date_from: e.target.value })} data-testid="filter-from" className="finora-input rounded-lg px-3 py-2 text-sm" />
            <input type="date" value={filters.date_to} onChange={(e) => setFilters({ ...filters, date_to: e.target.value })} data-testid="filter-to" className="finora-input rounded-lg px-3 py-2 text-sm" />
          </div>
          <div className="flex items-center gap-2 mt-3">
            <button onClick={applyFilters} data-testid="filter-apply" className="bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] px-3 py-1.5 rounded-lg text-sm font-medium">Apply</button>
            <button onClick={resetFilters} className="border border-[#1F2924] text-[#94A3B8] hover:text-[#F8FAFC] px-3 py-1.5 rounded-lg text-sm">Reset</button>
          </div>
        </div>
      )}

      {showForm && (
        <div className="finora-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-lg">New Transaction</h3>
            <button onClick={() => setShowForm(false)} className="p-1 text-[#94A3B8] hover:text-[#F8FAFC]">
              <X className="w-4 h-4" />
            </button>
          </div>
          <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value, category_id: "" })} data-testid="form-type" className="finora-input rounded-lg px-3 py-2.5 text-sm">
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
            <input type="number" step="0.01" required placeholder="Amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} data-testid="form-amount" className="finora-input rounded-lg px-3 py-2.5 text-sm" />
            <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} data-testid="form-date" className="finora-input rounded-lg px-3 py-2.5 text-sm" />
            <select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} data-testid="form-category" className="finora-input rounded-lg px-3 py-2.5 text-sm">
              <option value="">Select category…</option>
              {filteredCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={form.cost_center_id} onChange={(e) => setForm({ ...form, cost_center_id: e.target.value })} data-testid="form-costcenter" className="finora-input rounded-lg px-3 py-2.5 text-sm">
              <option value="">Select cost center…</option>
              {costCenters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={form.vendor_id} onChange={(e) => setForm({ ...form, vendor_id: e.target.value })} data-testid="form-vendor" className="finora-input rounded-lg px-3 py-2.5 text-sm">
              <option value="">Select vendor…</option>
              {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
            <select value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })} data-testid="form-payment" className="finora-input rounded-lg px-3 py-2.5 text-sm">
              {PAYMENT_METHODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
            <input placeholder="Note (optional)" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} data-testid="form-note" className="finora-input rounded-lg px-3 py-2.5 text-sm md:col-span-2" />

            <div className="md:col-span-3 border-t border-[#1F2924] pt-3 mt-1">
              <label className="flex items-center gap-2 text-sm text-[#94A3B8]">
                <input type="checkbox" checked={form.recurring} onChange={(e) => setForm({ ...form, recurring: e.target.checked })} data-testid="form-recurring" className="accent-[#10B981]" />
                <span>Recurring transaction</span>
              </label>
              {form.recurring && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
                  <div>
                    <label className="overline block mb-1">Interval</label>
                    <select value={form.recurring_interval} onChange={(e) => setForm({ ...form, recurring_interval: e.target.value })} data-testid="form-recurring-interval" className="finora-input rounded-lg px-3 py-2.5 text-sm w-full">
                      {RECURRING_INTERVALS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="overline block mb-1">Ends on (optional)</label>
                    <input type="date" value={form.recurring_end_date} onChange={(e) => setForm({ ...form, recurring_end_date: e.target.value })} data-testid="form-recurring-end" className="finora-input rounded-lg px-3 py-2.5 text-sm w-full" />
                  </div>
                </div>
              )}
            </div>

            <div className="md:col-span-3">
              <label className="overline block mb-1.5">Attach receipt (image or PDF)</label>
              <input
                type="file"
                ref={fileInputRef}
                accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                onChange={(e) => uploadReceipt(e.target.files?.[0])}
                className="hidden"
                data-testid="form-receipt-input"
              />
              {form.receipt_file_id ? (
                <div className="flex items-center gap-2 p-3 rounded-lg border border-[#10B981]/30 bg-[#10B981]/5" data-testid="form-receipt-attached">
                  <Paperclip className="w-4 h-4 text-[#10B981]" />
                  <span className="text-sm flex-1 truncate">{form.receipt_filename}</span>
                  <button type="button" onClick={clearAttachedReceipt} className="text-xs text-[#EF4444] hover:underline">Remove</button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  data-testid="form-receipt-upload-btn"
                  className="w-full flex items-center justify-center gap-2 border border-dashed border-[#1F2924] hover:border-[#10B981] hover:bg-[#10B981]/5 disabled:opacity-60 py-3 rounded-lg text-sm text-[#94A3B8] transition-colors"
                >
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  {uploading ? "Uploading…" : "Click to upload receipt (JPG/PNG/PDF, max 10 MB)"}
                </button>
              )}
            </div>

            <button type="submit" disabled={creating} data-testid="form-submit" className="flex items-center justify-center gap-2 bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] disabled:opacity-60 px-4 py-2.5 rounded-lg text-sm font-medium md:col-span-1">
              {creating && <Loader2 className="w-4 h-4 animate-spin" />} Save transaction
            </button>
          </form>
        </div>
      )}

      <div className="finora-card overflow-hidden">
        {loading ? (
          <div className="py-16 flex items-center justify-center text-[#94A3B8]"><Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading…</div>
        ) : txs.length === 0 ? (
          <div className="py-16 text-center text-[#64748B]">No transactions match your filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#0b100d] border-b border-[#1F2924]">
                <tr className="text-left">
                  <th className="px-4 py-3 overline">Date</th>
                  <th className="px-4 py-3 overline">Type</th>
                  <th className="px-4 py-3 overline">Category</th>
                  <th className="px-4 py-3 overline">Cost Center</th>
                  <th className="px-4 py-3 overline">Vendor</th>
                  <th className="px-4 py-3 overline">Method</th>
                  <th className="px-4 py-3 overline">Receipt</th>
                  <th className="px-4 py-3 overline text-right">Amount</th>
                  <th className="px-4 py-3 overline"></th>
                </tr>
              </thead>
              <tbody>
                {txs.map((t) => (
                  <tr key={t.id} className="border-b border-[#1F2924] last:border-0 hover:bg-white/[0.02] transition-colors" data-testid={`tx-row-${t.id}`}>
                    <td className="px-4 py-3 font-mono text-xs text-[#94A3B8] whitespace-nowrap">
                      {t.date}
                      {t.recurring && <div className="text-[9px] uppercase tracking-widest text-[#10B981] mt-0.5">↻ {t.recurring_interval || "recurring"}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${t.type === "income" ? "bg-[#10B981]/10 text-[#10B981]" : "bg-[#F59E0B]/10 text-[#F59E0B]"}`}>
                        {t.type === "income" ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        {t.type}
                      </span>
                    </td>
                    <td className="px-4 py-3">{t.category_name || "—"}</td>
                    <td className="px-4 py-3 text-[#94A3B8]">{t.cost_center_name || "—"}</td>
                    <td className="px-4 py-3 text-[#94A3B8]">{t.vendor_name || "—"}</td>
                    <td className="px-4 py-3 text-xs font-mono uppercase text-[#94A3B8]">{(t.payment_method || "").replace("_", " ")}</td>
                    <td className="px-4 py-3">
                      {t.receipt_file_id ? (
                        <button
                          onClick={() => openReceiptPreview(t.receipt_file_id, t.receipt_filename)}
                          data-testid={`tx-receipt-${t.id}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#10B981]/10 border border-[#10B981]/30 text-[#10B981] hover:bg-[#10B981]/20 text-xs"
                        >
                          <Paperclip className="w-3 h-3" />
                          View
                        </button>
                      ) : (
                        <span className="text-xs text-[#64748B]">—</span>
                      )}
                    </td>
                    <td className={`px-4 py-3 text-right font-mono ${t.type === "income" ? "text-[#10B981]" : "text-[#F59E0B]"}`}>
                      {t.type === "income" ? "+" : "-"}{formatMoney(t.amount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => remove(t.id)} data-testid={`tx-delete-${t.id}`} className="p-1.5 rounded text-[#64748B] hover:text-[#EF4444] hover:bg-red-500/5" aria-label="Delete">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {previewFileId && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={closePreview}
          data-testid="receipt-preview-overlay"
        >
          <div
            className="finora-card max-w-3xl w-full max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-[#1F2924]">
              <div className="flex items-center gap-2 min-w-0">
                {(previewMeta?.contentType || "").includes("pdf") ? (
                  <FileText className="w-4 h-4 text-[#10B981] flex-shrink-0" />
                ) : (
                  <ImageIcon className="w-4 h-4 text-[#10B981] flex-shrink-0" />
                )}
                <span className="text-sm truncate">{previewMeta?.filename}</span>
              </div>
              <div className="flex items-center gap-2">
                {previewBlobUrl && (
                  <a
                    href={previewBlobUrl}
                    download={previewMeta?.filename}
                    data-testid="receipt-download"
                    className="p-1.5 rounded text-[#94A3B8] hover:text-[#10B981] hover:bg-white/5"
                  >
                    <Download className="w-4 h-4" />
                  </a>
                )}
                <button onClick={closePreview} data-testid="receipt-close" className="p-1.5 rounded text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-[#0b100d] flex items-center justify-center p-4">
              {!previewBlobUrl ? (
                <Loader2 className="w-6 h-6 animate-spin text-[#10B981]" />
              ) : (previewMeta?.contentType || "").includes("pdf") ? (
                <iframe title={previewMeta?.filename} src={previewBlobUrl} className="w-full h-[75vh] rounded-lg bg-white" />
              ) : (
                <img src={previewBlobUrl} alt={previewMeta?.filename} className="max-w-full max-h-[75vh] rounded-lg" />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
