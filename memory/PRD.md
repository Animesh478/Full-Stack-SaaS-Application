# Finora — Product Requirements Document

## Original problem statement
Modern, premium fintech SaaS dashboard called **Finora** for small businesses and teams to manage expenses, income, budgets, and financial insights. Stripe/Brex/Ramp-inspired. Dark mode only, green primary. Multi-tenant with 6 roles. AI-powered insights via Gemini 3 Pro.

## Architecture
- **Backend**: FastAPI + MongoDB (motor), JWT auth, emergentintegrations for Gemini 3 Pro.
- **Frontend**: React (JSX) + TailwindCSS + shadcn/ui + Recharts + Manrope/Outfit/Space Mono fonts.
- All API routes prefixed with `/api`. Frontend uses `REACT_APP_BACKEND_URL`.

## User personas
1. **MSME business owner** (Org Admin) — sets up org, invites team, owns budgets.
2. **Finance/Accounts team** (Accounts Manager / Income / Expense Manager) — records and classifies transactions.
3. **Auditor** — read-only reports + CSV export + audit logs.
4. **Viewer** — read-only dashboards.

## Core requirements (static)
- Multi-tenant organizations with role-based access (6 roles).
- Expense + income tracking with categories, cost centers, vendors, payment methods.
- Budgets per cost center per month, with breach alerts.
- Category approval workflow (Org Admin approves non-admin submissions).
- 6-month financial dashboard with 5 KPIs and 5 charts.
- AI Assistant with live financial snapshot context (Gemini 3 Pro).
- In-app notifications (budget, spike, subscription, info).
- Audit logs (Org Admin + Auditor only).
- CSV export (Org Admin + Auditor).
- Free vs Pro plan UI (mock billing, toggle org.plan).

## What's been implemented (Feb 2026 — Phase 1 MVP)
### Backend (`/app/backend`)
- `server.py` — 30+ endpoints under `/api`
- `auth.py` — bcrypt, JWT (PyJWT), role permission matrix
- `models.py` — Pydantic models for all entities
- `seed.py` — auto-seeds every new org with 12 categories, 5 cost centers, 16 vendors, ~200+ transactions over 6 months, budgets, notifications
- `ai_service.py` — Gemini 3 Pro via `emergentintegrations` with live financial snapshot system prompt
- JWT_SECRET and EMERGENT_LLM_KEY in `.env`

### Frontend (`/app/frontend/src`)
- 4 public pages: Landing, Login, Signup, Forgot Password
- 12 private pages: Dashboard, Transactions, Budgets, Cost Centers, Categories, Reports, AI Assistant, Team Members, Notifications, Audit Logs, Profile, Billing
- Dashboard layout with sidebar + glassmorphism topbar + floating AI widget
- AiAssistant supports floating + embedded modes with suggested prompts, markdown rendering
- Full emerald green dark theme (#10B981) with Outfit/Manrope/Space Mono typography
- All interactive elements have `data-testid` attributes

### Testing
- Backend: 30/30 pytest tests passing (`/app/backend/tests/backend_test.py`)
- Frontend: all 12 sidebar routes navigate correctly, login/signup/dashboard work end-to-end, AI widget opens

## Prioritized backlog

### P0 (blocking) — none ✅ MVP complete

### P1 (polish)
- File uploads (receipt images, PDFs) — S3/object storage integration
- CSV bulk transaction import with column mapping
- PDF report generation (auditor role)
- Email delivery for forgot-password and member invites (Resend)
- Real Stripe subscription billing (replace mock)

### P2 (growth)
- Recurring transaction auto-generation (cron)
- Anomaly detection rules (separate from AI suggestions)
- Multi-currency support (currently USD only per spec)
- Mobile responsive polish for Transactions table
- Export audit logs as CSV
- Onboarding wizard with org industry + template categories

### P3 (enterprise)
- SSO (SAML / Google Workspace / Okta)
- Public API + webhooks
- Row-level custom permissions per cost center
- Budget forecasting via AI

## Test credentials
See `/app/memory/test_credentials.md`

## Next task list
1. Add file upload module (receipts + CSV import)
2. Integrate Stripe for real Pro subscription billing
3. Wire Resend for member-invite and reset-password emails
4. Add PDF report generation
