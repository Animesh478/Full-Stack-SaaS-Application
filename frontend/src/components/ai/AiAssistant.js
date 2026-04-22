import React, { useEffect, useRef, useState } from "react";
import { Sparkles, X, Send, Loader2, Zap, ArrowUpRight } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";

function renderMarkdown(text) {
  // Minimal: bold (**) and bullets
  const lines = text.split("\n");
  return lines.map((line, i) => {
    const bolded = line.replace(/\*\*(.*?)\*\*/g, '<strong class="text-[#10B981]">$1</strong>');
    if (/^\s*[-•]\s/.test(line)) {
      return (
        <div key={i} className="flex gap-2 text-sm leading-relaxed">
          <span className="text-[#10B981] mt-1">•</span>
          <span dangerouslySetInnerHTML={{ __html: bolded.replace(/^\s*[-•]\s/, "") }} />
        </div>
      );
    }
    if (/^#+\s/.test(line)) {
      return (
        <div key={i} className="font-display text-base text-[#F8FAFC] mt-3 mb-1"
          dangerouslySetInnerHTML={{ __html: bolded.replace(/^#+\s/, "") }} />
      );
    }
    if (line.trim() === "") return <div key={i} className="h-2" />;
    return <div key={i} className="text-sm leading-relaxed" dangerouslySetInnerHTML={{ __html: bolded }} />;
  });
}

export default function AiAssistant({ embedded = false }) {
  const [open, setOpen] = useState(embedded);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [suggested, setSuggested] = useState([]);
  const endRef = useRef(null);

  useEffect(() => {
    api.get("/ai/suggested-prompts").then((r) => setSuggested(r.data.prompts)).catch(() => {});
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  const send = async (text) => {
    const t = (text || input).trim();
    if (!t || busy) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", text: t }]);
    setBusy(true);
    try {
      const r = await api.post("/ai/chat", { message: t });
      setMessages((m) => [...m, { role: "ai", text: r.data.response }]);
    } catch (e) {
      toast.error(e?.response?.data?.detail || "AI request failed");
      setMessages((m) => [...m, { role: "ai", text: "I couldn't process that request. Please try again." }]);
    } finally {
      setBusy(false);
    }
  };

  if (!embedded && !open) {
    return (
      <button
        onClick={() => setOpen(true)}
        data-testid="ai-assistant-toggle"
        className="fixed bottom-6 right-6 z-40 group flex items-center gap-2 px-4 py-3 rounded-full
          bg-gradient-to-br from-[#10B981] to-[#059669] text-[#090C0A] font-medium text-sm
          shadow-[0_10px_40px_rgba(16,185,129,0.35)] hover:shadow-[0_14px_50px_rgba(16,185,129,0.55)]
          transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5"
      >
        <Sparkles className="w-4 h-4" />
        <span className="font-display">Ask Finora AI</span>
      </button>
    );
  }

  const containerCls = embedded
    ? "w-full h-[70vh] flex flex-col rounded-2xl overflow-hidden border border-[#1F2924] bg-[#0b100d]"
    : "fixed bottom-6 right-6 z-40 w-[min(420px,95vw)] h-[min(620px,85vh)] flex flex-col rounded-2xl overflow-hidden border border-[#10B981]/30 bg-[#0b100d]/95 backdrop-blur-2xl shadow-[0_0_60px_rgba(16,185,129,0.2)]";

  return (
    <div className={containerCls} data-testid="ai-assistant-panel">
      <div className="px-5 py-4 border-b border-[#1F2924] flex items-center gap-3 bg-gradient-to-r from-[#10B981]/10 to-transparent">
        <div className="w-8 h-8 rounded-lg bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center">
          <Sparkles className="w-4 h-4 text-[#10B981]" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-display text-sm font-medium">Finora AI</div>
          <div className="overline text-[9px]">Gemini 3 Pro · Financial Intelligence</div>
        </div>
        {!embedded && (
          <button
            onClick={() => setOpen(false)}
            data-testid="ai-assistant-close"
            className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        {messages.length === 0 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#1F2924] bg-[#111814] p-4">
              <div className="flex items-center gap-2 mb-2">
                <Zap className="w-4 h-4 text-[#10B981]" />
                <span className="font-display font-medium text-sm">Welcome to Finora AI</span>
              </div>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                Ask questions about your organization's financial data. I analyze
                trends, compare periods, flag anomalies and suggest optimizations.
              </p>
            </div>
            <div>
              <div className="overline mb-2">Suggested Prompts</div>
              <div className="space-y-2">
                {suggested.slice(0, 6).map((p) => (
                  <button
                    key={p}
                    onClick={() => send(p)}
                    data-testid={`ai-prompt-${p.substring(0, 15).replace(/\s+/g, "-").toLowerCase()}`}
                    className="w-full text-left text-sm px-3 py-2.5 rounded-lg border border-[#1F2924]
                      bg-[#111814] text-[#F8FAFC] hover:border-[#10B981]/50 hover:bg-[#10B981]/5
                      transition-colors flex items-center justify-between group"
                  >
                    <span>{p}</span>
                    <ArrowUpRight className="w-4 h-4 text-[#64748B] group-hover:text-[#10B981]" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            {m.role === "user" ? (
              <div className="max-w-[85%] px-4 py-2.5 rounded-2xl bg-[#10B981] text-[#090C0A] text-sm">
                {m.text}
              </div>
            ) : (
              <div className="max-w-[95%] px-4 py-3 rounded-2xl bg-[#111814] border border-[#1F2924] text-[#F8FAFC] space-y-1">
                {renderMarkdown(m.text)}
              </div>
            )}
          </div>
        ))}

        {busy && (
          <div className="flex items-center gap-2 text-[#94A3B8] text-sm">
            <Loader2 className="w-4 h-4 animate-spin text-[#10B981]" />
            <span>Analyzing your finances…</span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="p-3 border-t border-[#1F2924]">
        <form
          onSubmit={(e) => { e.preventDefault(); send(); }}
          className="flex items-center gap-2 finora-input rounded-xl px-3 py-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your finances…"
            data-testid="ai-assistant-input"
            className="bg-transparent outline-none text-sm flex-1 text-[#F8FAFC] placeholder:text-[#64748B]"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            data-testid="ai-assistant-send"
            className="p-1.5 rounded-lg bg-[#10B981] text-[#090C0A] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#34D399] transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
