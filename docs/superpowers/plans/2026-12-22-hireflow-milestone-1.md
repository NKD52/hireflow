# HireFlow Milestone 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and verify Milestone 1 of HireFlow — a production-quality Next.js App Router + hosted Supabase HR operations and employee onboarding platform for Northstar Industries with one-click isolated demo workspaces, duplicate prevention, interactive onboarding, and split-screen document verification.

**Architecture:** Wave 1 establishes the single source of truth sequentially (Next.js 15 + Tailwind/shadcn anti-slop design tokens, complete 26-table hosted Supabase schema/RLS/SQL RPCs/demo PDFs, Auth + Demo APIs, and App Shell). Wave 2 fans out 3 independent vertical slices in parallel subagents (Slice A: Overview Dashboard + Command Palette + Notifications; Slice B: Employees Directory + Duplicate Prevention + 4-Step Wizard + Profile; Slice C: Onboarding Kanban/Workspace + Documents + Split-Screen Viewer + Activity/Settings/Help), each gated by Vitest, `typecheck`, `lint`, and a fresh reviewer. Wave 3 runs cross-slice wiring, `/graphify` architecture check, Playwright E2E (desktop + mobile), and production build verification.

**Tech Stack:** Next.js 15 (App Router, React 19), TypeScript (strict), Tailwind CSS, shadcn/ui, Supabase (`@supabase/supabase-js`, `@supabase/ssr`, PostgreSQL, Auth, Storage, Realtime), TanStack Query v5, TanStack Table v8, `@dnd-kit/core` + `@dnd-kit/sortable`, React Hook Form, Zod, Recharts, Lucide React, Sonner, `date-fns`, Motion, `pdfjs-dist`, `pdf-lib`, Vitest, Playwright.

**Spec:** [docs/superpowers/specs/2026-12-22-hireflow-milestone-1-design.md](file:///d:/vscode/hireflow/docs/superpowers/specs/2026-12-22-hireflow-milestone-1-design.md)

## Global Constraints

- **Fictional identity:** Organization is `Northstar Industries`; exclusively fictional Pakistani and international employee names; locally generated watermarked DEMO PDFs only; never encourage real ID uploads.
- **Zero fake data:** Every visible metric, chart, table, and action must query Supabase PostgreSQL / Auth / Storage; zero `localStorage` backend fakes, zero random numbers during render, zero placeholder pages or dead links.
- **Anti-AI-slop visual floor:** Canvas `#F7F8FA` / dark `#0F1115`, Surface `#FFFFFF` / `#16181D`, Border `#E4E4E7` / `#272A33`, Text `#171717` / `#F4F4F5`, Secondary `#71717A` / `#A1A1AA`, Accent `#5046E5` / `#6366F1`, Success `#15803D`, Warning `#B45309`, Error `#B91C1C`. Geist Sans + Geist Mono (`tabular-nums`). **Banned:** `rounded-full` status/filter pills, glow shadows, gradients, glassmorphism, tracked ALL-CAPS eyebrows, middle-dot meta chrome (`A · B · C`), `→` button suffixes, emoji icons, floating shadowed KPI cards. Use `6px` square status markers + plain sentence-case labels or `4px` flat bordered micro-tags; `6px` initials square avatars.
- **Security & isolation:** Never expose `SUPABASE_SERVICE_ROLE_KEY` to the browser (`import 'server-only'`); enforce workspace isolation and RBAC (`admin`, `hr_manager`, `employee`) in both PostgreSQL RLS and Next.js Route Handlers; Demo Role Switcher strictly gated to `is_demo = true` orgs owned by `auth.uid()`.
- **Performance:** Server-side pagination, indexed queries, onboarding summary columns maintained atomically in Postgres; zero N+1 per-row document/progress fetches.
- **Verification gates:** Every task ends with passing Vitest tests + `npm run typecheck` + `npm run lint` + git commit; final milestone passes `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, and Playwright desktop + mobile E2E.

## Review Focus

1. **Concurrent duplicate employee creation race:** Simultaneous `POST /api/employees` with case/whitespace-equivalent emails (`Amina@northstar.io` vs ` amina@northstar.io `) must commit once (`201`) and return structured `409 Conflict` on the second without throwing a 500 (pinned in Task 6).
2. **Spoofed or oversized document uploads:** Uploading a `.pdf` lacking `%PDF-` magic bytes, an unsupported extension, or >5 MB payload must be rejected with `400` server-side before writing to Supabase Storage (pinned in Task 9).
3. **Demo privilege escalation & cross-tenant access:** Calling `POST /api/demo/switch-role` on a non-demo org returns `403`; accessing another organization's employee/document UUID returns `404`/`403` with zero data leaked (pinned in Task 4 & Task 11).
4. **Onboarding compliance loss vs. completed stability:** Rejecting/expiring a mandatory document in `account_setup` must auto-regress `current_stage` to `documents_pending` and reject dragging to `ready_to_join` with the exact missing doc title; the same event on a `completed` employee must keep `employment_status = 'active'` (pinned in Task 8).
5. **CSV formula injection & hostile URL query params:** Employee fields starting with `=`, `+`, `-`, `@` must be single-quote-escaped in CSV output, and invalid pagination/sort params (`page=-5`, `sort=invalid`) on `GET /api/employees` must safely clamp/default without 500 (pinned in Task 6).

---

## File Structure Map

```text
d:/vscode/hireflow/
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   │   ├── 20261222000100_core_schema.sql
│   │   ├── 20261222000200_rls_and_storage.sql
│   │   ├── 20261222000300_rpc_functions.sql
│   │   └── 20261222000400_seed_demo_workspace.sql
│   └── seed.sql
├── scripts/
│   └── generate-demo-pdfs.ts
├── src/
│   ├── middleware.ts
│   ├── types/
│   │   ├── database.ts
│   │   └── domain.ts
│   ├── lib/
│   │   ├── supabase/{client.ts,server.ts,admin.ts,middleware.ts}
│   │   ├── permissions/{rbac.ts,guards.ts}
│   │   ├── validations/{auth.ts,employee.ts,onboarding.ts,document.ts,settings.ts}
│   │   └── utils/{cn.ts,csv.ts,file-magic.ts,normalize.ts,rate-limit.ts,dates.ts}
│   ├── providers/{query-provider.tsx,theme-provider.tsx}
│   ├── components/
│   │   ├── ui/               # shadcn primitives tuned to zero-pill/zero-glow tokens
│   │   ├── layout/{app-shell.tsx,sidebar.tsx,topbar.tsx,demo-banner.tsx,quick-create-menu.tsx}
│   │   └── shared/{status-indicator.tsx,avatar-square.tsx,empty-state.tsx,confirm-dialog.tsx,command-palette.tsx,notification-popover.tsx}
│   ├── services/{demo.service.ts,dashboard.service.ts,employee.service.ts,onboarding.service.ts,document.service.ts,activity.service.ts,settings.service.ts,search.service.ts,notification.service.ts}
│   ├── features/
│   │   ├── auth/{login-form.tsx,reset-password-form.tsx}
│   │   ├── dashboard/{dashboard-view.tsx,kpi-strip.tsx,dashboard-charts.tsx,operational-panels.tsx}
│   │   ├── employees/{employees-table.tsx,employee-filters.tsx,employee-wizard.tsx,duplicate-warning-panel.tsx,employee-profile-view.tsx}
│   │   ├── onboarding/{onboarding-view.tsx,onboarding-kanban.tsx,onboarding-table.tsx,onboarding-workspace-drawer.tsx}
│   │   ├── documents/{documents-view.tsx,document-upload-dropzone.tsx,document-viewer-modal.tsx,pdf-canvas-renderer.tsx,verification-checklist-panel.tsx}
│   │   ├── activity/{activity-log-view.tsx}
│   │   ├── settings/{settings-view.tsx,document-requirements-panel.tsx,org-taxonomy-panel.tsx}
│   │   └── help/{help-view.tsx}
│   └── app/
│       ├── layout.tsx, page.tsx, globals.css
│       ├── (auth)/{login/page.tsx,reset-password/page.tsx}
│       ├── (dashboard)/{layout.tsx,dashboard/page.tsx,employees/page.tsx,employees/[id]/page.tsx,onboarding/page.tsx,documents/page.tsx,activity/page.tsx,settings/page.tsx,help/page.tsx}
│       └── api/
│           ├── demo/{create/route.ts,reset/route.ts,switch-role/route.ts}
│           ├── dashboard/route.ts
│           ├── search/route.ts
│           ├── notifications/{route.ts,[id]/read/route.ts,read-all/route.ts}
│           ├── employees/{route.ts,[id]/route.ts,[id]/restore/route.ts,bulk/route.ts,check-duplicates/route.ts,drafts/route.ts,export/route.ts}
│           ├── onboarding/{route.ts,[id]/route.ts,[id]/transition/route.ts,[id]/steps/[stepId]/route.ts,[id]/tasks/[taskId]/route.ts}
│           ├── documents/{route.ts,[id]/route.ts,[id]/signed-url/route.ts,[id]/approve/route.ts,[id]/reject/route.ts,requirements/route.ts}
│           ├── activity/route.ts
│           └── settings/{organization/route.ts,departments/route.ts,positions/route.ts,document-types/route.ts}
└── tests/
    ├── unit/{normalize.test.ts,csv.test.ts,file-magic.test.ts,rbac.test.ts,onboarding-rules.test.ts,document-expiry.test.ts}
    ├── integration/{demo-isolation.test.ts,employees-duplicates.test.ts,onboarding-documents.test.ts}
    └── e2e/{hireflow-core.spec.ts,responsive.spec.ts}
```

---

## Wave 1 — Foundation (Sequential)

### Task 1: Project Scaffold, Anti-Slop Design Tokens & Core Utilities

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `.env.example`, `.gitignore`
- Create: `src/app/globals.css`, `src/app/layout.tsx`, `src/providers/query-provider.tsx`, `src/providers/theme-provider.tsx`
- Create: `src/components/shared/status-indicator.tsx`, `src/components/shared/avatar-square.tsx`, `src/components/shared/empty-state.tsx`, `src/components/shared/confirm-dialog.tsx`
- Create: `src/lib/utils/cn.ts`, `src/lib/utils/normalize.ts`, `src/lib/utils/csv.ts`, `src/lib/utils/file-magic.ts`, `src/lib/utils/dates.ts`
- Test: `tests/unit/normalize.test.ts`, `tests/unit/csv.test.ts`, `tests/unit/file-magic.test.ts`

**Interfaces:**
- Consumes: none
- Produces:
  - `normalizeEmail(email: string): string`, `normalizePhone(phone: string): string`, `normalizeName(name: string): string`
  - `sanitizeCsvCell(value: unknown): string`, `buildCsv(headers: string[], rows: unknown[][]): string`
  - `validateUploadMagicBytes(buffer: Uint8Array, declaredMime: string, maxBytes?: number): { ok: true; detectedMime: 'application/pdf' | 'image/png' | 'image/jpeg' } | { ok: false; error: string }`
  - Shared UI primitives: `StatusIndicator`, `AvatarSquare`, `EmptyState`, `ConfirmDialog`, plus core shadcn/ui components (`Button`, `Input`, `Select`, `Dialog`, `Sheet`, `DropdownMenu`, `Tabs`, `Table`, `Checkbox`, `Skeleton`, `Tooltip`, `Command`) styled with flat borders, `4px–10px` radii, zero `rounded-full` pills, zero glows.

- [ ] **Step 1: Initialize git repo, Next.js 15 TypeScript app, and install core + dev dependencies**
  - Initialize `git init` in `d:\vscode\hireflow`, scaffold Next.js 15 App Router with Tailwind CSS + strict TypeScript + `src/` dir, initialize shadcn/ui, install `@supabase/supabase-js`, `@supabase/ssr`, `server-only`, `@tanstack/react-query`, `@tanstack/react-table`, `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `react-hook-form`, `@hookform/resolvers`, `zod`, `recharts`, `lucide-react`, `sonner`, `date-fns`, `motion`, `pdfjs-dist`, `pdf-lib`, `next-themes`, and dev deps `vitest`, `@vitejs/plugin-react`, `@testing-library/react`, `jsdom`, `@playwright/test`, `tsx`.
  - Add npm scripts: `lint`, `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `test:e2e` (`playwright test`), `build`, `db:generate-pdfs`.
  - Create `.env.example` documenting `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_APP_URL`.

- [ ] **Step 2: Configure Geist fonts & exact anti-slop CSS variables in `src/app/globals.css` and `src/app/layout.tsx`**
  - Define light/dark CSS custom properties matching the exact spec hex values (`#F7F8FA`, `#FFFFFF`, `#F1F2F6`, `#E4E4E7`, `#171717`, `#71717A`, `#5046E5`, `#15803D`, `#B45309`, `#B91C1C` and dark equivalents).
  - Load `Geist` and `Geist_Mono` via `next/font/google`, wire `ThemeProvider` + `QueryProvider` + `Toaster` (Sonner).

- [ ] **Step 3: Write failing unit tests for normalization, CSV injection protection, and file magic-byte validation**
  - `tests/unit/normalize.test.ts`: asserts `normalizeEmail("  Amina.Tariq@Northstar.IO ") === "amina.tariq@northstar.io"`, `normalizePhone("+92 (300) 555-0192") === "923005550192"`, `normalizeName("  Amina   Tariq ") === "amina tariq"`.
  - `tests/unit/csv.test.ts`: asserts formula cells `=CMD|'/C calc'!A0`, `+1+1`, `-2+3`, `@SUM(A1)` are prefixed with `'`; asserts commas, quotes, and newlines are RFC-4180 quoted.
  - `tests/unit/file-magic.test.ts`: asserts valid `%PDF-1.4` bytes pass as `application/pdf`, PNG (`89 50 4E 47`) and JPEG (`FF D8 FF`) pass, spoofed HTML labeled `application/pdf` fails, and buffer > `5 * 1024 * 1024` bytes fails.

- [ ] **Step 4: Run Vitest to verify tests fail**
  - Run: `npm run test` -> Expected: FAIL (modules missing).

- [ ] **Step 5: Implement utility modules and shared zero-pill UI components**
  - Implement `src/lib/utils/{cn.ts,normalize.ts,csv.ts,file-magic.ts,dates.ts}` and `src/components/shared/{status-indicator.tsx,avatar-square.tsx,empty-state.tsx,confirm-dialog.tsx}` (strictly using `6px` square status markers and `6px` neutral square avatars — zero `rounded-full` pills or glows).

- [ ] **Step 6: Verify tests, typecheck, and lint pass, then commit**
  - Run: `npm run test; npm run typecheck; npm run lint` -> Expected: all PASS.
  - Commit: `git commit -m "chore: initialize HireFlow Next.js app, anti-slop tokens, and core utilities"`

---

### Task 2: Hosted Supabase Schema, Indexes, RLS, Storage & SQL RPCs

**Files:**
- Create: `supabase/config.toml`
- Create: `supabase/migrations/20261222000100_core_schema.sql`
- Create: `supabase/migrations/20261222000200_rls_and_storage.sql`
- Create: `supabase/migrations/20261222000300_rpc_functions.sql`
- Create: `supabase/migrations/20261222000400_seed_demo_workspace.sql`
- Create: `scripts/generate-demo-pdfs.ts`
- Create: `src/types/database.ts`, `src/types/domain.ts`, `src/lib/permissions/rbac.ts`
- Test: `tests/unit/rbac.test.ts`, `tests/unit/onboarding-rules.test.ts`, `tests/unit/document-expiry.test.ts`

**Interfaces:**
- Consumes: `src/lib/utils/normalize.ts`
- Produces:
  - All 26 PostgreSQL tables + `pg_trgm` extension + partial unique indexes (`employees(organization_id, normalized_email) WHERE deleted_at IS NULL`, `employees(organization_id, employee_code) WHERE deleted_at IS NULL`) + performance indexes.
  - Private bucket `employee-documents` + workspace-scoped Storage RLS policies + `demo-templates/` read policy.
  - PostgreSQL RPCs: `check_employee_duplicates`, `recalculate_onboarding_summary`, `reconcile_onboarding_summaries`, `transition_onboarding_stage`, `seed_demo_workspace`, `cleanup_expired_demo_workspaces`.
  - Pure TypeScript rule helpers mirroring DB invariants for instant UI + unit testing: `canAccessRoute(role, path)`, `canPerformAction(role, action, context)`, `evaluateStageTransition(state, targetStage)`, `computeDocumentExpiryStatus(status, expiresAt, warningDays, now)`.

- [ ] **Step 1: Write failing unit tests for RBAC matrix, onboarding stage rules, and document expiry calculations**
  - `tests/unit/rbac.test.ts`: verifies `admin` vs `hr_manager` (limited settings/activity) vs `employee` (own profile/docs only, forbidden from `/activity`, approving docs, org settings) and confirms demo role switching is rejected when `isDemo === false`.
  - `tests/unit/onboarding-rules.test.ts`: verifies all 8 stage gates, blocking `verification_complete`/`ready_to_join`/`completed` when mandatory docs are missing/rejected/expired, returning exact missing doc titles, blocking direct drag out of `completed`, and compliance regression rule (`account_setup` -> `documents_pending` vs `completed` staying `active`).
  - `tests/unit/document-expiry.test.ts`: verifies `expiring_soon` counts as compliant, `expired` revokes compliance, boundary tests at `0`, `30`, `31`, and `-1` days.

- [ ] **Step 2: Run Vitest to verify tests fail**
  - Run: `npm run test` -> Expected: FAIL.

- [ ] **Step 3: Author SQL migrations (schema, RLS/Storage, RPCs, deterministic Northstar Industries demo seed)**
  - `20261222000100_core_schema.sql`: all 26 normalized tables, enums/check constraints, generated `full_name`/`normalized_email`, `pg_trgm` GIN index, partial unique indexes, composite operational indexes, `updated_at` triggers.
  - `20261222000200_rls_and_storage.sql`: RLS enabled on all 26 tables, helper functions `auth_org_ids()` and `auth_org_role(org_id)`, role-aware read/write policies, append-only `activity_logs` (no UPDATE/DELETE), private `employee-documents` bucket + Storage RLS policies.
  - `20261222000300_rpc_functions.sql`: `check_employee_duplicates` (active hard-block + archived soft warning + `pg_trgm` / phone soft warning), `recalculate_onboarding_summary` (with compliance regression guard), `reconcile_onboarding_summaries`, `transition_onboarding_stage` (transactional validation + reopen flow + activity log), `cleanup_expired_demo_workspaces`.
  - `20261222000400_seed_demo_workspace.sql`: deterministic date-relative Northstar Industries seeder (120 employees with Pakistani + international names, 8 departments, 15 positions, 25 active onboarding records, ~200 documents pre-materialized including all 8 explicit demo scenarios — `Bilal Mahmood`, `Kamran Siddiqui`, `Amina Tariq` bound to `organization_members.employee_id`, `Hannah Lindholm`, `Usman Qureshi`, `Sofia Alvarez`, `Tariq Javed` archived, `Zainab Farooq` duplicate trigger — 60 tasks, 3 months leave history, 150 activity logs, 15 notifications, 12 automation executions).

- [ ] **Step 4: Implement `scripts/generate-demo-pdfs.ts`, domain types, and pure TS permission/onboarding/expiry helpers**
  - `scripts/generate-demo-pdfs.ts` uses `pdf-lib` to generate clean fictional watermarked DEMO PDF templates (`identification.pdf`, `resume.pdf`, `offer-letter.pdf`, `nda.pdf`, `driving-license.pdf`, `insurance.pdf`, `registration.pdf`, `employment-agreement.pdf`, `university-letter.pdf`, `internship-agreement.pdf`) and uploads them once to `employee-documents/demo-templates/` when run against hosted Supabase.

- [ ] **Step 5: Link hosted Supabase via CLI (`npx supabase link`) & push migrations + upload demo PDFs**
  - Verify hosted Supabase connection (prompt user for project ref / login only if not already authenticated in CLI), run `npx supabase db push`, run `npm run db:generate-pdfs`, verify Anonymous Auth & Realtime enabled.

- [ ] **Step 6: Verify tests, typecheck, and lint pass, then commit**
  - Run: `npm run test; npm run typecheck; npm run lint` -> Expected: all PASS.
  - Commit: `git commit -m "feat: add Supabase 26-table schema, RLS, SQL RPCs, and Northstar demo seeder"`

---

### Task 3: Supabase Client Layer, Auth Pages & Isolated Demo Workspace APIs

**Files:**
- Create: `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/admin.ts`, `src/lib/supabase/middleware.ts`, `src/middleware.ts`
- Create: `src/lib/permissions/guards.ts`, `src/lib/utils/rate-limit.ts`, `src/lib/validations/auth.ts`
- Create: `src/services/demo.service.ts`
- Create: `src/app/page.tsx`, `src/app/(auth)/login/page.tsx`, `src/app/(auth)/reset-password/page.tsx`
- Create: `src/features/auth/login-form.tsx`, `src/features/auth/reset-password-form.tsx`
- Create: `src/app/api/demo/create/route.ts`, `src/app/api/demo/reset/route.ts`, `src/app/api/demo/switch-role/route.ts`

**Interfaces:**
- Consumes: Task 2 Supabase schema + `seed_demo_workspace` / `cleanup_expired_demo_workspaces` RPCs + `src/lib/permissions/rbac.ts`
- Produces:
  - `requireSessionContext(): Promise<{ userId: string; orgId: string; role: OrgRole; employeeId: string | null; isDemo: boolean; orgName: string }>` (used by every API route and Server Component)
  - `requireRole(allowed: OrgRole[]): Promise<SessionContext>`
  - Working `/login`, `/reset-password`, `/` redirect, `POST /api/demo/create` (rate-limited + opportunistic expired cleanup), `POST /api/demo/reset`, `POST /api/demo/switch-role` (strictly `is_demo === true`).

- [ ] **Step 1: Implement Supabase SSR clients, `admin.ts` (`import 'server-only'`), session middleware, and `requireSessionContext` / `requireRole` guards**
  - Protect all `/(dashboard)/*` routes via `src/middleware.ts`; redirect unauthenticated requests to `/login` and authenticated `/login` visits to `/dashboard`.

- [ ] **Step 2: Implement `demo.service.ts` and `/api/demo/{create,reset,switch-role}` Route Handlers**
  - `POST /api/demo/create`: enforces IP rate limit (5/hr), calls `cleanup_expired_demo_workspaces()`, verifies authenticated anonymous session, creates `organizations` (`is_demo: true`, `expires_at: +24h`) + `demo_workspaces` (25 MB storage limit), invokes `seed_demo_workspace(org_id, user_id)`.
  - `POST /api/demo/reset`: enforces session rate limit (10/hr), verifies demo ownership, wipes workspace child rows & storage uploads under `{org_id}/`, re-runs `seed_demo_workspace`.
  - `POST /api/demo/switch-role`: verifies `is_demo === true` AND `demo_workspaces.owner_user_id === userId`; rejects non-demo orgs with `403`; updates `organization_members.role` (`admin` | `hr_manager` | `employee`).

- [ ] **Step 3: Build focused utilitarian `/login` and `/reset-password` pages**
  - Matches ASCII wireframe: centered `400px` `1px`-bordered panel on `#F7F8FA`, prominent primary **Explore Live Demo** button (signs in via `supabase.auth.signInAnonymously()` -> calls `POST /api/demo/create` -> redirects to `/dashboard`), email/password form with show/hide toggle, Forgot Password trigger, Zod validation, accessible error alerts.

- [ ] **Step 4: Verify typecheck, lint, and build, then commit**
  - Run: `npm run typecheck; npm run lint` -> Expected: PASS.
  - Commit: `git commit -m "feat: add Supabase auth, middleware, login UI, and isolated demo APIs"`

---

### Task 4: Persistent Application Shell & Demo Security Integration Tests (Wave 1 Gate)

**Files:**
- Create: `src/app/(dashboard)/layout.tsx`
- Create: `src/components/layout/app-shell.tsx`, `src/components/layout/sidebar.tsx`, `src/components/layout/topbar.tsx`, `src/components/layout/demo-banner.tsx`, `src/components/layout/quick-create-menu.tsx`
- Create: `tests/integration/demo-isolation.test.ts`

**Interfaces:**
- Consumes: Task 3 `requireSessionContext`, `/api/demo/{reset,switch-role}`
- Produces:
  - Persistent collapsible sidebar (only active Milestone 1 links: Overview, Employees, Onboarding, Documents, Activity Logs [hidden for `employee`], Settings, Help), responsive mobile drawer, sidebar footer with workspace/avatar/role/sign-out, top bar with dynamic breadcrumbs, `Ctrl+K` trigger slot, Notification slot, Theme toggle, Quick Create dropdown (Add Employee, Start Onboarding, Upload Document), and flat Demo Banner (`Demo workspace — All data is fictional`, Role Switcher, Reset Demo).

- [ ] **Step 1: Write failing integration test `tests/integration/demo-isolation.test.ts`**
  - Tests Review Focus #3: creates two isolated demo workspaces (A and B) via Supabase anonymous sessions, asserts Visitor A cannot read or update Visitor B's employees via RLS, asserts switching role on a non-demo org returns `403`, asserts switching demo role to `employee` restricts visibility to `Amina Tariq` only, and asserts reset restores clean seed state (cleans up test orgs in `afterAll`).

- [ ] **Step 2: Build the collapsible App Shell, Sidebar, Topbar, Demo Banner, and Quick Create Menu**
  - Enforce zero-pill flat hairline styling (`1px solid var(--border-default)`, active nav left border or subtle `#F1F2F6` highlight, no rounded-full chips, no glows).

- [ ] **Step 3: Run Gate 1 verification (integration test + unit tests + typecheck + lint + build)**
  - Run: `npm run test; npm run typecheck; npm run lint; npm run build` -> Expected: all PASS.
  - Commit: `git commit -m "feat: add collapsible app shell, demo banner, and tenant isolation tests"`

---

## Wave 2 — Three Parallel Vertical Slices

> **Parallelism rule:** Slices A, B, and C own disjoint `src/features/*`, `src/services/*`, and `src/app/api/*` paths. Dispatch 3 fresh subagents in parallel; each slice must pass its Vitest suite, `typecheck`, `lint`, and a fresh Code + Anti-AI-Slop Reviewer before Wave 3.

### Slice A — Task 5: Overview Dashboard, Global Search (`Ctrl+K`) & Notification Center

**Files:**
- Create: `src/services/dashboard.service.ts`, `src/services/search.service.ts`, `src/services/notification.service.ts`
- Create: `src/app/api/dashboard/route.ts`, `src/app/api/search/route.ts`, `src/app/api/notifications/route.ts`, `src/app/api/notifications/[id]/read/route.ts`, `src/app/api/notifications/read-all/route.ts`
- Create: `src/features/dashboard/{dashboard-view.tsx,kpi-strip.tsx,dashboard-charts.tsx,operational-panels.tsx}`
- Create: `src/components/shared/{command-palette.tsx,notification-popover.tsx}`
- Create: `src/app/(dashboard)/dashboard/page.tsx`, `src/app/(dashboard)/dashboard/loading.tsx`
- Modify: `src/components/layout/topbar.tsx` (mount `CommandPalette` and `NotificationPopover`)
- Test: `tests/unit/dashboard-metrics.test.ts`

**Interfaces:**
- Consumes: `requireSessionContext`, `buildCsv`, `StatusIndicator`, `AvatarSquare`, `EmptyState`
- Produces:
  - `GET /api/dashboard?range=7d|30d|90d|12m` -> `{ kpis, growthSeries, departmentDistribution, onboardingFunnel, leaveTrends, documentBreakdown, recentAdditions, pendingActions, upcomingJoins, expiringDocuments, recentActivity, onboardingProgress }`
  - `GET /api/search?q=<query>` -> `{ employees, departments, documents, tasks }` (workspace- & RBAC-scoped)
  - `GET /api/notifications`, `POST /api/notifications/[id]/read`, `POST /api/notifications/read-all` + Supabase Realtime subscription filtered by `organization_id`.

- [ ] **Step 1: Write failing unit tests for dashboard period delta math and range boundaries**
  - `tests/unit/dashboard-metrics.test.ts`: asserts previous-period percentage delta handling (including zero baseline), date-range window calculation for `7d`/`30d`/`90d`/`12m`, and CSV export sanitization of dashboard summary rows.

- [ ] **Step 2: Run Vitest to confirm failure**
  - Run: `npx vitest run tests/unit/dashboard-metrics.test.ts` -> Expected: FAIL.

- [ ] **Step 3: Implement `dashboard.service.ts`, `search.service.ts`, `notification.service.ts` and their Route Handlers**
  - Use batched aggregate SQL/Supabase queries (no per-employee loops); enforce RBAC (`employee` role sees self-scoped overview/search results).

- [ ] **Step 4: Build `/dashboard` UI (unified hairline-divided 4-col KPI strip, 5 Recharts charts, operational panels, CSV export) + `CommandPalette` (`Ctrl+K`/`Cmd+K`) + `NotificationPopover`**
  - Lazy-load Recharts via `next/dynamic` with clean skeleton loaders; clicking any KPI cell navigates to the filtered target route (`/employees`, `/onboarding`, `/documents?status=pending_review`, `/employees?status=on_leave`).

- [ ] **Step 5: Verify slice tests, typecheck, and lint pass, then commit**
  - Run: `npx vitest run tests/unit/dashboard-metrics.test.ts; npm run typecheck; npm run lint` -> Expected: PASS.
  - Commit: `git commit -m "feat(dashboard): add live overview analytics, command palette, and notifications"`

---

### Slice B — Task 6: Employee Directory, Intelligent Duplicate Prevention & 4-Step Wizard

**Files:**
- Create: `src/lib/validations/employee.ts`, `src/services/employee.service.ts`
- Create: `src/app/api/employees/route.ts`, `src/app/api/employees/[id]/route.ts`, `src/app/api/employees/[id]/restore/route.ts`, `src/app/api/employees/bulk/route.ts`, `src/app/api/employees/check-duplicates/route.ts`, `src/app/api/employees/drafts/route.ts`, `src/app/api/employees/export/route.ts`
- Create: `src/features/employees/{employees-table.tsx,employee-filters.tsx,employee-wizard.tsx,duplicate-warning-panel.tsx}`
- Create: `src/app/(dashboard)/employees/page.tsx`, `src/app/(dashboard)/employees/loading.tsx`
- Test: `tests/integration/employees-duplicates.test.ts`

**Interfaces:**
- Consumes: `requireSessionContext`, `check_employee_duplicates` RPC, `normalizeEmail`/`normalizePhone`, `buildCsv`, `StatusIndicator`, `AvatarSquare`, `ConfirmDialog`
- Produces:
  - `GET /api/employees` (server-side pagination, debounced search, multi-column filtering, validated sort allowlist, status/department/type filters, archived toggle, returns employee + joined department/position + `onboarding_records` summary columns in ONE query — zero N+1)
  - `POST /api/employees`, `PATCH /api/employees/[id]` (exact duplicate `409` guard + soft override logging to `activity_logs` + automatic onboarding record/requirements/steps/tasks creation)
  - `DELETE /api/employees/[id]` (soft delete `deleted_at`), `POST /api/employees/[id]/restore`, `POST /api/employees/bulk`
  - `POST /api/employees/check-duplicates` (debounced live check returning `{ blockingMatches, warningMatches }`)
  - `GET/PUT/DELETE /api/employees/drafts`, `GET /api/employees/export` (safe CSV)
  - Reusable `DuplicateWarningPanel` and `EmployeeWizard` components (also consumed by Quick Create).

- [ ] **Step 1: Write failing integration tests `tests/integration/employees-duplicates.test.ts`**
  - Pins Review Focus #1 & #5:
    - Concurrent `POST /api/employees` with case/whitespace-equivalent email commits once (`201`) and returns structured `409 Conflict` on the second.
    - Similar name (`Zainab Faruq`) or matching normalized phone returns non-blocking soft warning; submitting with `override_reason` succeeds and inserts an `activity_logs` audit row.
    - Archived employee match returns soft warning with `is_archived: true` and restores cleanly via `POST /api/employees/[id]/restore`.
    - Editing an employee (`PATCH /api/employees/[id]`) detects duplicates excluding self (`p_exclude_id`).
    - Malformed query params (`page=-5&pageSize=9999&sort=drop_table`) on `GET /api/employees` clamp safely and return `200`.
    - CSV export escapes `=CMD|...` formula payloads.

- [ ] **Step 2: Run integration test to verify failure**
  - Run: `npx vitest run tests/integration/employees-duplicates.test.ts` -> Expected: FAIL.

- [ ] **Step 3: Implement Zod schemas, `employee.service.ts`, and all `/api/employees/*` Route Handlers**
  - Enforce `admin`/`hr_manager` for mutations; scope `employee` role to own record; translate Postgres `23505` unique violation into structured `409` duplicate response.

- [ ] **Step 4: Build `/employees` TanStack Table directory, 4-step Add Employee Wizard (with draft persistence), and Duplicate Warning Panel**
  - Full feature set: sticky table header, horizontal scroll, column visibility, adjustable page size, row selection, bulk archive/status actions, URL-synced filters, saved filter preferences (persisted in `organizations.settings` / user prefs), confirmation dialogs, debounced live duplicate check while typing with **View Existing Profile**, **Restore Archived Profile** (when archived), and **Proceed with justification** override flow.

- [ ] **Step 5: Verify tests, typecheck, and lint pass, then commit**
  - Run: `npx vitest run tests/integration/employees-duplicates.test.ts; npm run typecheck; npm run lint` -> Expected: PASS.
  - Commit: `git commit -m "feat(employees): add TanStack directory, 4-step wizard, and duplicate prevention"`

---

### Slice B — Task 7: Detailed Employee Profile (`/employees/[id]`)

**Files:**
- Create: `src/features/employees/employee-profile-view.tsx`, `src/features/employees/employee-edit-dialog.tsx`
- Create: `src/app/(dashboard)/employees/[id]/page.tsx`, `src/app/(dashboard)/employees/[id]/loading.tsx`

**Interfaces:**
- Consumes: `employee.service.ts` (`GET/PATCH /api/employees/[id]`), `DuplicateWarningPanel`, onboarding/document/leave/task/activity queries for the employee
- Produces:
  - Functional `/employees/[id]` profile header (avatar square, full name, designation, monospace employee ID, department, status indicator, contact info, manager link, joining date, Edit button with live duplicate check, Quick actions dropdown) and all 6 working tabs: **Overview**, **Documents** (upload & preview trigger), **Onboarding** (interactive checklist & progress), **Leave** (balances & seeded/live requests), **Tasks** (assigned tasks & status toggle), **Activity** (chronological audit stream).

- [ ] **Step 1: Implement `employee-profile-view.tsx`, `employee-edit-dialog.tsx` (with live duplicate checking via `p_exclude_id` and non-destructive position-change requirement recalculation), and `/employees/[id]/page.tsx`**
- [ ] **Step 2: Verify `employee` role can open only their own profile (`403` / redirect for others) and edit only permitted contact fields**
- [ ] **Step 3: Verify typecheck, lint, and tests pass, then commit**
  - Run: `npm run test; npm run typecheck; npm run lint` -> Expected: PASS.
  - Commit: `git commit -m "feat(employees): add 6-tab employee profile and duplicate-checked edit flow"`

---

### Slice C — Task 8: Onboarding Kanban Board, Table View & Slide-Over Workspace

**Files:**
- Create: `src/lib/validations/onboarding.ts`, `src/services/onboarding.service.ts`
- Create: `src/app/api/onboarding/route.ts`, `src/app/api/onboarding/[id]/route.ts`, `src/app/api/onboarding/[id]/transition/route.ts`, `src/app/api/onboarding/[id]/steps/[stepId]/route.ts`, `src/app/api/onboarding/[id]/tasks/[taskId]/route.ts`
- Create: `src/features/onboarding/{onboarding-view.tsx,onboarding-kanban.tsx,onboarding-table.tsx,onboarding-workspace-drawer.tsx}`
- Create: `src/app/(dashboard)/onboarding/page.tsx`, `src/app/(dashboard)/onboarding/loading.tsx`
- Test: `tests/integration/onboarding-documents.test.ts` (Part 1: onboarding transitions & regression)

**Interfaces:**
- Consumes: `requireSessionContext`, `transition_onboarding_stage` & `recalculate_onboarding_summary` RPCs, `StatusIndicator`, `AvatarSquare`, `ConfirmDialog`
- Produces:
  - `GET /api/onboarding` (returns stage counts + paginated/board records from denormalized summary columns in a single efficient query)
  - `GET/PATCH /api/onboarding/[id]` (detail workspace payload: employee, checklist steps, required documents, onboarding tasks, internal notes, activity timeline, next available action)
  - `POST /api/onboarding/[id]/transition` (drag-and-drop & CTA stage changes + audited reopen from `completed`)
  - `PATCH /api/onboarding/[id]/steps/[stepId]`, `PATCH /api/onboarding/[id]/tasks/[taskId]` (auto-recalculates summary progress)
  - `OnboardingWorkspaceDrawer` reusable from `/onboarding` and employee quick actions.

- [ ] **Step 1: Write failing integration tests in `tests/integration/onboarding-documents.test.ts` covering onboarding state machine**
  - Pins Review Focus #4: attempting `transition_onboarding_stage` to `verification_complete` while mandatory docs remain unapproved fails (`422`) with exact missing doc names; completing all docs/steps/tasks transitions to `completed` and sets `employees.employment_status = 'active'`; rejecting a mandatory doc while in `account_setup` auto-regresses to `documents_pending`; rejecting/expiring a doc on a `completed` employee keeps `active`; reopening `completed` with reason reverts status to `onboarding` and increments `reopened_count`.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npx vitest run tests/integration/onboarding-documents.test.ts` -> Expected: FAIL.

- [ ] **Step 3: Implement `onboarding.service.ts` and `/api/onboarding/*` Route Handlers**
- [ ] **Step 4: Build `/onboarding` Kanban board (`@dnd-kit/core` with optimistic move + exact error toast & rollback on blocked transition), Table View (8 stage tabs with live counts), and slide-over `OnboardingWorkspaceDrawer`**
- [ ] **Step 5: Verify tests, typecheck, and lint pass, then commit**
  - Run: `npx vitest run tests/integration/onboarding-documents.test.ts; npm run typecheck; npm run lint` -> Expected: PASS.
  - Commit: `git commit -m "feat(onboarding): add Kanban board, table view, workspace drawer, and stage rules"`

---

### Slice C — Task 9: Document Management, Verification Workflow & Split-Screen Viewer

**Files:**
- Create: `src/lib/validations/document.ts`, `src/services/document.service.ts`
- Create: `src/app/api/documents/route.ts`, `src/app/api/documents/[id]/route.ts`, `src/app/api/documents/[id]/signed-url/route.ts`, `src/app/api/documents/[id]/approve/route.ts`, `src/app/api/documents/[id]/reject/route.ts`, `src/app/api/documents/requirements/route.ts`
- Create: `src/features/documents/{documents-view.tsx,document-upload-dropzone.tsx,document-viewer-modal.tsx,pdf-canvas-renderer.tsx,verification-checklist-panel.tsx}`
- Create: `src/app/(dashboard)/documents/page.tsx`, `src/app/(dashboard)/documents/loading.tsx`
- Modify: `tests/integration/onboarding-documents.test.ts` (Part 2: upload magic bytes, signed URL, versioning, approve/reject rollup)

**Interfaces:**
- Consumes: `validateUploadMagicBytes`, `recalculate_onboarding_summary` RPC, private Supabase Storage `employee-documents`, `StatusIndicator`
- Produces:
  - `GET /api/documents` (search, status/category/employee/expiry filters, pagination), `POST /api/documents` (multipart upload: server-side magic-byte + 5 MB + 25 MB demo quota validation -> Supabase Storage upload -> creates `document_versions` row -> updates `employee_documents` to `pending_review` -> recalculates onboarding summary)
  - `PATCH/DELETE /api/documents/[id]` (rename, replace version, archive), `GET /api/documents/[id]/signed-url` (5-min private signed URL after workspace/RBAC check)
  - `POST /api/documents/[id]/approve`, `POST /api/documents/[id]/reject` (`decision: 'rejected' | 'replacement_requested'`, required `reason`, triggers `recalculate_onboarding_summary` + notification + activity log)
  - `POST/PATCH/DELETE /api/documents/requirements` (custom employee-specific requirements + non-destructive recalculation)
  - Signature **Split-Screen Document Viewer** (`pdfjs-dist` lazy-loaded canvas + image viewer: zoom `-`/`+`, fit-to-width, page prev/next, rotate 90°, fullscreen, keyboard shortcuts `+`/`-`/`0`/`r`/`f`/`Esc`, version switcher, side-by-side employee verification checklist on desktop, approve/reject controls, clear fictional-demo upload disclaimer).

- [ ] **Step 1: Extend `tests/integration/onboarding-documents.test.ts` with failing document validation & verification tests**
  - Pins Review Focus #2: spoofed `.pdf` (HTML bytes) and >5 MB upload rejected with `400` before Storage write; valid watermarked PDF uploads as `v1` (`pending_review`), returns signed URL, replacing creates `v2` preserving `v1` history, approving increments `onboarding_records.approved_document_count` and advances stage when all mandatory docs are approved.

- [ ] **Step 2: Implement `document.service.ts` and `/api/documents/*` Route Handlers**
- [ ] **Step 3: Build `/documents` management table/grid, multi-file drag-drop uploader, and lazy-loaded Split-Screen Document Viewer**
- [ ] **Step 4: Wire inline document upload and viewer preview into `OnboardingWorkspaceDrawer` and Employee Profile Documents tab**
- [ ] **Step 5: Verify tests, typecheck, and lint pass, then commit**
  - Run: `npx vitest run tests/integration/onboarding-documents.test.ts; npm run typecheck; npm run lint` -> Expected: PASS.
  - Commit: `git commit -m "feat(documents): add verified storage uploads, versioning, and split-screen viewer"`

---

### Slice C — Task 10: Activity Logs, Settings (Document Templates & Taxonomy) & Help ("Behind the Product")

**Files:**
- Create: `src/lib/validations/settings.ts`, `src/services/activity.service.ts`, `src/services/settings.service.ts`
- Create: `src/app/api/activity/route.ts`, `src/app/api/settings/organization/route.ts`, `src/app/api/settings/departments/route.ts`, `src/app/api/settings/positions/route.ts`, `src/app/api/settings/document-types/route.ts`
- Create: `src/features/activity/activity-log-view.tsx`
- Create: `src/features/settings/{settings-view.tsx,document-requirements-panel.tsx,org-taxonomy-panel.tsx}`
- Create: `src/features/help/help-view.tsx`
- Create: `src/app/(dashboard)/activity/page.tsx`, `src/app/(dashboard)/settings/page.tsx`, `src/app/(dashboard)/help/page.tsx`

**Interfaces:**
- Consumes: `requireSessionContext`, `requireRole`, `StatusIndicator`, `ConfirmDialog`, `/api/demo/reset`
- Produces:
  - `/activity`: server-filtered audit log (by actor, action, entity type, date range) showing previous vs. updated JSON diffs; `hr_manager` limited to operational events; `employee` blocked (`403` / redirected).
  - `/settings`: tabbed DB-persisted settings — Personal Profile, Appearance, Demo Reset (all demo users); Departments, Job Positions, Position Document Requirement Templates (`admin` & `hr_manager`); Organization Information (`admin` only).
  - `/help`: Quick Start guide for recruiters (listing the 8 seeded demo scenarios by name, e.g. `Zainab Farooq` for duplicate detection, `Kamran Siddiqui` for expired doc) + **Behind the Product** technical write-up covering duplicate prevention, indexing, onboarding state management, permissions, and query optimization (factual only — no unmeasured claims).

- [ ] **Step 1: Implement `activity.service.ts`, `settings.service.ts`, and `/api/activity` + `/api/settings/*` Route Handlers with strict RBAC checks**
- [ ] **Step 2: Build `/activity`, `/settings` (including Document Requirements template editor), and `/help` views**
- [ ] **Step 3: Verify tests, typecheck, and lint pass, then commit**
  - Run: `npm run test; npm run typecheck; npm run lint` -> Expected: PASS.
  - Commit: `git commit -m "feat(system): add activity logs, configurable settings/doc templates, and help page"`

---

## Wave 3 — Integration, Playwright E2E, Graphify & Deployment Readiness

### Task 11: Cross-Slice Wiring, Playwright E2E (Desktop & Mobile), Graphify Check & Production Verification

**Files:**
- Modify: `src/components/layout/quick-create-menu.tsx`, `src/components/shared/command-palette.tsx` (confirm every quick action opens its real modal/route)
- Create: `tests/e2e/hireflow-core.spec.ts`, `tests/e2e/responsive.spec.ts`
- Create: `README.md` (architecture overview, Mermaid DB ER diagram, API reference, hosted Supabase + Vercel setup, testing guide)

**Interfaces:**
- Consumes: All Milestone 1 pages & APIs
- Produces: Verified production build, passing unit + integration + Playwright E2E suite, `/graphify` architecture map, deployment-ready README.

- [ ] **Step 1: Wire all cross-slice links & Quick Create triggers**
  - Verify KPI card click-throughs, Quick Create (Add Employee -> opens wizard, Start Onboarding -> `/onboarding`, Upload Document -> opens upload modal), Employee Profile -> Document Viewer & Onboarding Drawer, and Command Palette actions.

- [ ] **Step 2: Write and run Playwright E2E tests (`tests/e2e/hireflow-core.spec.ts` & `tests/e2e/responsive.spec.ts`)**
  - Desktop (1440×900) end-to-end journey against live app + hosted Supabase:
    1. Open `/login` -> click **Explore Live Demo** -> land on `/dashboard` with 120 seeded employees and demo banner visible.
    2. Open `/employees` -> create a new employee via 4-step wizard -> verify persisted after page reload.
    3. Trigger exact duplicate block (existing email) and soft duplicate warning (`Zainab Faruq`) -> override with justification -> verify entry in `/activity`.
    4. Upload a sample watermarked PDF in `/documents` -> open Split-Screen Viewer -> approve document -> verify onboarding progress updates.
    5. In `/onboarding`, attempt invalid drag to `Verification Complete` on employee with missing doc -> verify exact error message & rollback; complete remaining steps/tasks and transition a ready employee (`Hannah Lindholm`) to `Completed` -> verify status becomes `Active`.
    6. Open `Ctrl+K` command palette -> search employee -> navigate to `/employees/[id]` -> verify all 6 tabs render live data.
    7. Export CSV from `/employees` -> assert download succeeds without errors.
    8. Switch Demo Role to `Employee` -> verify `/activity` is inaccessible and only `Amina Tariq` is visible -> switch back to `Admin` -> click **Reset Demo** -> verify workspace resets cleanly.
  - Mobile (390×844): verify no horizontal page overflow, sidebar drawer opens/closes cleanly, `/employees` table scrolls cleanly inside its container, and Document Viewer stacks cleanly without overlap.

- [ ] **Step 3: Run `/graphify` on `src/` to inspect module boundaries & confirm zero broken/circular dependencies**
- [ ] **Step 4: Write `README.md` (architecture, Mermaid ER diagram, API endpoints, Supabase CLI + Vercel deployment guide, manual setup checklist)**
- [ ] **Step 5: Run full verification gate (`verification-before-completion`)**
  - Run: `npm run lint; npm run typecheck; npm run test; npm run build; npm run test:e2e` -> Expected: ALL PASS with zero errors or hydration warnings.
  - Final commit: `git commit -m "chore: add Playwright E2E suite, README, and verify Milestone 1 production build"`
