import React, { useEffect, useState } from "react";
import { FileText, Download, FileBarChart2, Loader2 } from "lucide-react";
import { api, API_BASE, formatMoney } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

export default function Reports() {
  const { user, org } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const canExport = ["org_admin", "auditor"].includes(user?.role);
  const isPro = org?.plan === "pro";

  useEffect(() => {
    api.get("/dashboard/overview").then((r) => setData(r.data)).finally(() => setLoading(false));
  }, []);

  const exportCsv = async () => {
    if (!canExport) { toast.error("Your role cannot export"); return; }
    try {
      const token = localStorage.getItem("finora_token");
      const resp = await fetch(`${API_BASE}/reports/transactions.csv`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error("Export failed");
      const text = await resp.json();
      const blob = new Blob([text], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "finora-transactions.csv";
      a.click();
      URL.revokeObjectURL(url);
      toast.success("CSV downloaded");
    } catch {
      toast.error("Export failed");
    }
  };

  const exportPdf = () => {
    if (!isPro) { toast.error("PDF export requires Pro plan"); return; }
    toast.info("PDF export — coming soon in full Pro release");
  };

  if (loading) {
    return <div className="py-12 flex items-center justify-center text-[#94A3B8]"><Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading…</div>;
  }

  return (
    <div className="space-y-6" data-testid="reports-page">
      <div>
        <div className="overline">Export</div>
        <h2 className="font-display text-2xl sm:text-3xl tracking-tight">Reports</h2>
        <p className="text-sm text-[#94A3B8] mt-1">Download transaction ledgers and period summaries.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="finora-card p-6">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-lg bg-[#10B981]/10 border border-[#10B981]/20 flex items-center justify-center">
              <FileText className="w-5 h-5 text-[#10B981]" />
            </div>
            <div>
              <div className="font-display text-lg">Transactions CSV</div>
              <div className="text-xs text-[#64748B] font-mono uppercase tracking-widest">Full ledger</div>
            </div>
          </div>
          <p className="text-sm text-[#94A3B8] mb-4">All transactions with categories, cost centers, vendors and notes.</p>
          <button onClick={exportCsv} disabled={!canExport} data-testid="report-csv-export"
            className="flex items-center gap-2 bg-[#10B981] text-[#090C0A] hover:bg-[#34D399] disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 rounded-lg text-sm font-medium">
            <Download className="w-4 h-4" /> Download CSV
          </button>
          {!canExport && <p className="text-xs text-[#64748B] mt-2">Only Org Admin and Auditor can export.</p>}
        </div>

        <div className="finora-card p-6 relative">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-lg bg-[#A855F7]/10 border border-[#A855F7]/20 flex items-center justify-center">
              <FileBarChart2 className="w-5 h-5 text-[#A855F7]" />
            </div>
            <div>
              <div className="font-display text-lg">Monthly PDF Report</div>
              <div className="text-xs text-[#64748B] font-mono uppercase tracking-widest">Pro feature</div>
            </div>
            {!isPro && <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-mono uppercase bg-[#A855F7]/10 text-[#A855F7] border border-[#A855F7]/30">PRO</span>}
          </div>
          <p className="text-sm text-[#94A3B8] mb-4">Executive PDF with KPIs, charts and category breakdowns.</p>
          <button onClick={exportPdf} data-testid="report-pdf-export"
            className="flex items-center gap-2 border border-[#1F2924] hover:border-[#A855F7] px-4 py-2 rounded-lg text-sm">
            <Download className="w-4 h-4" /> {isPro ? "Generate PDF" : "Upgrade to Pro"}
          </button>
        </div>
      </div>

      {data && (
        <div className="finora-card p-6">
          <div className="overline mb-1">Summary · {data.current_month}</div>
          <h3 className="font-display text-lg mb-4">Snapshot preview</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <div className="overline">Income</div>
              <div className="font-display text-2xl text-[#10B981]">{formatMoney(data.income_current)}</div>
            </div>
            <div>
              <div className="overline">Expense</div>
              <div className="font-display text-2xl text-[#F59E0B]">{formatMoney(data.expense_current)}</div>
            </div>
            <div>
              <div className="overline">Net</div>
              <div className="font-display text-2xl">{formatMoney(data.net_current)}</div>
            </div>
            <div>
              <div className="overline">Budget utilization</div>
              <div className="font-display text-2xl">{data.budget_utilization.toFixed(0)}%</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
