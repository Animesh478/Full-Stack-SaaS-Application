import React from "react";
import AiAssistant from "@/components/ai/AiAssistant";

export default function AiAssistantPage() {
  return (
    <div className="space-y-6" data-testid="ai-page">
      <div>
        <div className="overline">AI Assistant · Gemini 3 Pro</div>
        <h2 className="font-display text-2xl sm:text-3xl tracking-tight">Ask Finora AI</h2>
        <p className="text-sm text-[#94A3B8] mt-1">
          Ask questions about trends, anomalies and optimization. Answers cite live numbers from your ledger.
        </p>
      </div>
      <AiAssistant embedded />
    </div>
  );
}
