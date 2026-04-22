"""AI service for Finora using Gemini 3 Pro via emergentintegrations."""
import base64
import json
import os
import re
import uuid
from typing import Any, Dict, List, Optional

from emergentintegrations.llm.chat import (
    ImageContent,
    LlmChat,
    UserMessage,
)

EMERGENT_LLM_KEY = os.environ["EMERGENT_LLM_KEY"]
GEMINI_MODEL = "gemini-3.1-pro-preview"


def _build_system_message(snapshot: Dict[str, Any]) -> str:
    return f"""You are Finora AI — an expert CFO-grade financial assistant embedded inside the Finora SaaS platform.
You analyze the user's organization financial data and produce sharp, structured, numeric insights.

ORGANIZATION FINANCIAL SNAPSHOT (live data):
- Organization: {snapshot.get('org_name')}
- Current Month ({snapshot.get('current_month')}):
  • Total Income: ${snapshot.get('income_current', 0):,.2f}
  • Total Expenses: ${snapshot.get('expense_current', 0):,.2f}
  • Net Balance: ${snapshot.get('net_current', 0):,.2f}
  • Budget Utilization: {snapshot.get('budget_utilization', 0):.1f}%
- Previous Month ({snapshot.get('previous_month')}):
  • Total Income: ${snapshot.get('income_previous', 0):,.2f}
  • Total Expenses: ${snapshot.get('expense_previous', 0):,.2f}

TOP EXPENSE CATEGORIES (this month):
{snapshot.get('top_categories_text', 'No data')}

COST CENTER SPEND (this month):
{snapshot.get('cost_center_text', 'No data')}

BUDGET VS ACTUAL:
{snapshot.get('budget_text', 'No data')}

RULES:
1. Be concise, use bullets and clear sections. Use bold markdown (**) for key numbers.
2. Always cite concrete figures from the snapshot when relevant.
3. When asked "why" questions, compare current vs previous month and pinpoint the driver category/cost center.
4. When asked to optimize, suggest 2-4 concrete, data-backed actions.
5. If data is insufficient, say so briefly and ask 1 clarifying question.
6. Never invent numbers not present in the snapshot.
"""


async def ask_finora_ai(
    message: str, session_id: str, snapshot: Dict[str, Any]
) -> str:
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=session_id,
        system_message=_build_system_message(snapshot),
    ).with_model("gemini", GEMINI_MODEL)

    response = await chat.send_message(UserMessage(text=message))
    return response


INVOICE_SYSTEM = """You are an invoice/receipt OCR assistant. Extract financial details from the document image provided.

Return ONLY a valid JSON object (no prose, no markdown fences) with these keys:
{
  "amount": <number or null>,
  "date": "<YYYY-MM-DD or null>",
  "vendor_name": "<string or null>",
  "vendor_guess_type": "<SaaS|Marketing|Cloud|Client|Travel|Real Estate|Consulting|Payments|Other or null>",
  "note": "<short description or null>",
  "type": "expense",
  "payment_method": "<bank_transfer|credit_card|ach|wire|cash or null>",
  "category_hint": "<one of the provided categories or null>",
  "confidence": <0.0-1.0>
}

Rules:
- amount must be the TOTAL/grand total payable (not subtotal/tax alone).
- date is the invoice/issue date in YYYY-MM-DD. If only month/year visible, use day 01.
- vendor_name is the biller/merchant.
- If you cannot read a field, set it to null.
- Output must be pure JSON, parseable by json.loads.
"""


def _strip_json_fence(text: str) -> str:
    t = text.strip()
    if t.startswith("```"):
        t = re.sub(r"^```(?:json)?\s*", "", t)
        t = re.sub(r"\s*```$", "", t)
    return t.strip()


async def extract_invoice_details(
    image_bytes: bytes,
    mime_type: str,
    known_categories: List[str],
    known_vendors: List[str],
) -> Dict[str, Any]:
    """Use Gemini 3 Pro vision to read an invoice / receipt and return structured fields."""
    image_b64 = base64.b64encode(image_bytes).decode("utf-8")
    prompt = (
        "Extract the transaction details from this invoice/receipt.\n\n"
        f"Known expense categories (prefer one of these for category_hint): {', '.join(known_categories) or 'none'}\n"
        f"Known vendors: {', '.join(known_vendors[:40]) or 'none'}\n\n"
        "Return JSON only."
    )

    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"invoice-{uuid.uuid4()}",
        system_message=INVOICE_SYSTEM,
    ).with_model("gemini", GEMINI_MODEL)

    user_msg = UserMessage(
        text=prompt,
        file_contents=[ImageContent(image_base64=image_b64)],
    )
    raw = await chat.send_message(user_msg)
    cleaned = _strip_json_fence(raw)
    try:
        data = json.loads(cleaned)
    except Exception:
        # try to find a json object in the string
        m = re.search(r"\{.*\}", cleaned, re.DOTALL)
        if not m:
            raise ValueError(f"AI returned non-JSON response: {raw[:200]}")
        data = json.loads(m.group(0))
    return data
