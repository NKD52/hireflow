# HireFlow — Employee Management & Onboarding Platform

HireFlow is a multi-tenant B2B HR operations platform for managing employee directories, compliance-gated onboarding pipelines, private document verification, and organization-wide audit trails. Built with **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, and **Supabase (PostgreSQL, Auth, Storage, Realtime)**.

> **Live Demo:** Visit `/login` and click **Explore Live Demo** to spin up a private, isolated 120-employee **Northstar Industries** workspace with instant role switching (`Admin` / `HR Manager` / `Employee`) and one-click reset.

---

## Core Engineering Highlights

- **Duplicate Employee Prevention (`pg_trgm` + Normalized Keys):** Real-time debounced duplicate checks across email, normalized phone digits, Employee ID, and trigram name similarity (`similarity(full_name, input) >= 0.45`). Exact active conflicts are hard-blocked; soft matches and archived profiles support audited override with mandatory justification or one-click profile restoration.
- **Transactional Onboarding State Machine:** An 8-stage pipeline (`draft` → `offer_sent` → `offer_accepted` → `documents_pending` → `documents_under_review` → `it_setup` → `ready_to_join` → `completed`) enforced by PostgreSQL `SECURITY DEFINER` RPCs (`transition_onboarding_stage`, `recalculate_onboarding_summary`). Stage gates block invalid transitions with exact missing-document or incomplete-step diagnostics and automatically promote employees to `Active` on completion.
- **Private Document Storage & Split-Screen Verification Viewer:** Files are validated server-side via magic-byte inspection (PDF/PNG/JPG, max 5 MB), stored in a private Supabase Storage bucket (`employee-documents`), and served exclusively through 60-second signed URLs. The Split-Screen Viewer pairs a PDF.js canvas (zoom, fit, rotate, page navigation, keyboard shortcuts) with a live verification checklist, approve/reject/request-replacement controls, and full version history.
- **Isolated Anonymous Demo Workspaces:** Each **Explore Live Demo** click authenticates an anonymous Supabase user and provisions an isolated organization seeded with 120 fictional employees, 8 departments, 15 positions, 25 active onboarding pipelines, ~210 versioned documents, 60 tasks, 3 months of leave history, and 150 audit logs—protected by row-level security (RLS) and resettable at any time.
- **Restrained B2B Design System:** Built for dense operational clarity using a crisp slate/blue light-and-dark palette, Inter + JetBrains Mono (`tabular-nums`), hairline borders, zero decorative gradients or glassmorphism, and full desktop (1440px) + mobile (390px) responsiveness.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 15.3 (App Router, Turbopack), React 19, TypeScript 5.8 |
| Styling & UI | Tailwind CSS v4, Radix UI primitives, Lucide icons, Sonner toasts, Motion |
| Data & Forms | TanStack Table v8, TanStack Query v5, React Hook Form, Zod, `cmdk`, `@dnd-kit`, Recharts |
| Backend & DB | Supabase PostgreSQL (`pg_trgm`), Row Level Security (RLS), RPC functions, Private Storage, Realtime |
| PDF Handling | `pdfjs-dist` (Split-Screen canvas viewer), `pdf-lib` (watermarked demo PDF generator) |
| Testing | Vitest + Testing Library (unit & integration), Playwright (desktop & mobile E2E) |

---

## Architecture Overview

```
src/
├── app/
│   ├── (auth)/                  # /login, /reset-password
│   ├── (dashboard)/             # /dashboard, /employees, /employees/[id], /onboarding, /documents, /activity, /settings, /help
│   └── api/                     # 31 REST route handlers (zod-validated, RBAC-guarded, rate-limited)
├── components/
│   ├── layout/                  # AppShell, Sidebar (collapsible + mobile Sheet), Topbar, DemoBanner, QuickCreateMenu
│   ├── shared/                  # CommandPalette (Ctrl+K), NotificationPopover (Realtime), StatusIndicator, AvatarSquare
│   └── ui/                      # Radix-based accessible primitives
├── features/                    # Domain UI modules (auth, dashboard, employees, onboarding, documents, activity, settings, help)
├── lib/
│   ├── domain/                  # Pure business rules (onboarding-rules, document-expiry)
│   ├── permissions/             # RBAC matrix & server session guards
│   ├── supabase/                # Server, browser, middleware, and service-role clients
│   ├── utils/                   # CSV export (injection-safe), file-magic, normalize, rate-limit, dates
│   └── validations/             # Zod schemas per domain
└── services/                    # Server-only data access & orchestration layer
```

### Core Database ER Diagram

```mermaid
erDiagram
    organizations ||--o{ organization_members : has
    organizations ||--o{ departments : has
    organizations ||--o{ positions : has
    organizations ||--o{ employees : employs
    organizations ||--o{ document_types : defines
    organizations ||--o{ onboarding_records : tracks
    organizations ||--o{ activity_logs : audits
    organizations ||--o| demo_workspaces : provisions

    profiles ||--o{ organization_members : joins
    departments ||--o{ positions : contains
    departments ||--o{ employees : assigns
    positions ||--o{ employees : assigns
    positions ||--o{ position_document_requirements : mandates

    employees ||--o{ onboarding_records : undergoes
    employees ||--o{ employee_document_requirements : requires
    employees ||--o{ employee_documents : owns
    employees ||--o{ tasks : assigned
    employees ||--o{ leave_requests : submits

    onboarding_records ||--o{ onboarding_steps : contains
    onboarding_records ||--o{ tasks : spawns

    document_types ||--o{ position_document_requirements : specifies
    document_types ||--o{ employee_document_requirements : specifies
    document_types ||--o{ employee_documents : categorizes

    employee_documents ||--o{ document_versions : versions
    employee_documents ||--o{ document_reviews : reviewed_by
```

---

## API Endpoints Reference

All API routes enforce Supabase session authentication, organization-scoped RLS, role-based permissions (`admin`, `hr_manager`, `employee`), and Zod input validation.

| Group | Method & Path | Description |
| --- | --- | --- |
| **Demo** | `POST /api/demo/create` | Provision isolated Northstar Industries workspace for anonymous session |
| | `POST /api/demo/reset` | Wipe uploaded demo files and re-seed workspace cleanly |
| | `POST /api/demo/switch-role` | Switch active demo persona (`admin`, `hr_manager`, `employee`) |
| **Dashboard & Search** | `GET /api/dashboard` | KPI strip, sparklines, charts, pending reviews, and upcoming joiners |
| | `GET /api/search?q=` | Unified `Ctrl+K` search across employees, departments, documents, tasks |
| **Employees** | `GET / POST /api/employees` | Paginated/filtered directory list & 4-step employee creation |
| | `PATCH /api/employees` | Save per-user directory filter & page-size preferences |
| | `GET / PATCH / DELETE /api/employees/[id]` | 6-tab employee profile, update, and soft-archive |
| | `POST /api/employees/[id]/restore` | Restore an archived employee profile |
| | `POST /api/employees/check-duplicates` | Real-time exact & `pg_trgm` fuzzy duplicate check |
| | `POST /api/employees/bulk` | Bulk mark active, mark inactive, or archive |
| | `GET / PUT / DELETE /api/employees/drafts` | Save, resume, or discard in-progress wizard drafts |
| | `GET /api/employees/export` | RFC 4180 CSV export with formula-injection neutralization |
| **Onboarding** | `GET / POST /api/onboarding` | List onboarding pipeline & initiate onboarding |
| | `GET / PATCH /api/onboarding/[id]` | Detailed workspace drawer & internal notes update |
| | `POST /api/onboarding/[id]/transition` | Server-validated stage transition or audited reopen |
| | `PATCH /api/onboarding/[id]/steps/[stepId]` | Toggle onboarding checklist step & recalculate progress |
| | `PATCH /api/onboarding/[id]/tasks/[taskId]` | Update onboarding task status |
| **Documents** | `GET / POST /api/documents` | Filtered compliance list & multipart upload with magic-byte check |
| | `GET / PATCH / DELETE /api/documents/[id]` | Document detail with version history, rename, and soft-archive |
| | `GET /api/documents/[id]/signed-url` | Generate 60-second signed Storage URL for a document version |
| | `POST /api/documents/[id]/approve` | Approve document & recalculate onboarding summary |
| | `POST /api/documents/[id]/reject` | Reject or request replacement with mandatory reason |
| | `GET / PUT /api/documents/requirements` | Manage position-level mandatory document rules |
| **Notifications & Audit** | `GET /api/notifications` | List workspace notifications & unread count |
| | `PATCH /api/notifications/[id]/read` | Mark single notification as read |
| | `POST /api/notifications/read-all` | Mark all notifications as read |
| | `GET /api/activity` | Filtered, paginated append-only audit log |
| **Settings** | `GET / PATCH /api/settings/organization` | Organization profile & working-day settings |
| | `GET / POST / PATCH / DELETE /api/settings/departments` | Department taxonomy CRUD |
| | `GET / POST / PATCH / DELETE /api/settings/positions` | Position taxonomy CRUD |
| | `GET / POST / PATCH / DELETE /api/settings/document-types` | Document type & expiration rule CRUD |

---

## Local Development & Hosted Supabase Setup

### 1. Prerequisites

- Node.js 20+ and npm
- A hosted [Supabase](https://supabase.com) project (or local Supabase CLI stack)

### 2. Install Dependencies & Environment Variables

```bash
git clone https://github.com/NKD52/hireflow.git
cd hireflow
npm install
```

Copy `.env.example` to `.env.local` and populate your Supabase credentials:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 3. Push Migrations & Seed Demo PDFs via Supabase CLI

```bash
# Authenticate and link to your hosted Supabase project
npx supabase login
npx supabase link --project-ref <your-project-ref>

# Push all 4 SQL migrations (core schema, RLS + Storage bucket, RPCs, demo seeder)
npx supabase db push

# Generate watermarked fictional DEMO PDFs and upload templates to Storage
npm run db:generate-pdfs
```

### 4. Enable Supabase Auth & Realtime Settings

In your Supabase Dashboard:
1. **Authentication → Providers → Anonymous Sign-Ins:** Enable **Allow anonymous sign-ins** (required for one-click **Explore Live Demo** workspaces).
2. **Database → Replication (Realtime):** Ensure `public.notifications` is enabled for Realtime broadcasts so the topbar notification popover updates live.

### 5. Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Vercel Deployment

1. Import `https://github.com/NKD52/hireflow` into Vercel.
2. Add the environment variables from `.env.example`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_APP_URL` (set to your production Vercel URL)
3. Deploy with the default Next.js build command (`npm run build`).
4. In Supabase **Authentication → URL Configuration**, add your production Vercel domain to **Site URL** and **Redirect URLs** (`https://<your-domain>/reset-password`).

---

## Testing & Verification Commands

```bash
npm run lint        # ESLint (Next.js core-web-vitals + TypeScript)
npm run typecheck   # TypeScript strict type-checking (tsc --noEmit)
npm run test        # Vitest unit & integration test suite
npm run test:e2e    # Playwright desktop (1440x900) & mobile (390x844) E2E suite
npm run build       # Production Next.js build verification
```

> **Note for E2E tests:** `npm run test:e2e` runs against `http://localhost:3000` (or `PLAYWRIGHT_BASE_URL`) and requires valid Supabase credentials in `.env.local` with Anonymous Sign-Ins enabled and migrations pushed.

---

## Roadmap

### Milestone 1 (Shipped)
- Multi-tenant PostgreSQL schema with strict RLS, `pg_trgm` duplicate detection, and transactional onboarding RPCs
- Isolated 120-employee Northstar Industries live demo with role switcher (`Admin` / `HR Manager` / `Employee`) and one-click reset
- Executive Dashboard with KPI strip, sparklines, Recharts analytics, pending document reviews, and upcoming joiners
- Full Employee Directory (TanStack Table, URL-synced filters, saved views, bulk actions, CSV export, 4-step wizard with draft resume, 6-tab profile)
- 8-stage Onboarding Pipeline (Kanban + Table + Workspace Drawer with server-enforced stage gates and audited reopen)
- Documents & Verification Vault (magic-byte validation, private Storage signed URLs, Split-Screen PDF/Image Viewer, version history, expiry status engine)
- Global `Ctrl+K` Command Palette, Realtime Notifications, Activity & Audit Log, Organization Settings, and Help Center

### Milestone 2 (Planned)
- Leave Management module (request submission, approval workflows, team calendar, holiday schedule management)
- Tasks & Checklists standalone board with comments and cross-team assignments
- Workflow Automation Engine builder UI (trigger/action rule execution and run history)
- Email & Slack notification delivery for document expiry reminders and Day-1 orientation digests
- SSO / SAML enterprise authentication and custom role permissions
