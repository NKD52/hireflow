# HireFlow — Milestone 1 Design Specification

**Date:** 2026-12-22  
**Project:** HireFlow (HR Operations & Employee Onboarding SaaS for Northstar Industries)  
**Target:** Production-quality full-stack portfolio showcase (hosted Supabase + Vercel-ready Next.js App Router)

---

## 1. Intent & Why

HireFlow demonstrates real-world full-stack HR software engineering rather than a generic CRUD mockup. It is built for technical recruiters (including Brighten Tech) to immediately test in a live, isolated demo workspace without signing up.

The two signature engineering showcases are:
1. **Intelligent Duplicate Employee Prevention** — debounced live detection during entry, exact database-level uniqueness enforcement (`email`, `employee_code`) under concurrency, and `pg_trgm` + normalized phone soft warnings with audited justified overrides.
2. **Transactional Onboarding & Document Verification** — dynamic job-position document templates, private Supabase Storage with signed URLs, a split-screen document viewer, atomic verification rollups (`current_stage`, doc/task counts, `progress_percentage`), and business-rule-enforced Kanban stage transitions.

---

## 2. Scope — Milestone 1 vs. Milestone 2

To ship a rock-solid, fully verified live deployment quickly without quality decay, delivery is split into two deployable milestones sharing a single up-front database schema.

### Milestone 1 (This Specification — Essential First Deploy)
- **Full Database Foundation (All 26 Tables):** Complete normalized PostgreSQL schema, indexes, RLS policies, SQL RPC functions, private Storage bucket policies, and reproducible Northstar Industries seed data (120 employees, 8 departments, 15 positions, 25 active onboarding records, ~200 documents with locally generated watermarked DEMO PDFs, seeded leave/tasks/activity/notifications/automations so every dashboard metric is 100% real).
- **Authentication & Isolated Demo Workspace:**
  - Polished `/login` page (HireFlow wordmark, email/password, show/hide password, forgot password with functional `/reset-password` callback route, Zod validation, loading/error states, prominent **Explore Live Demo** CTA). No public `/signup` flow in Milestone 1 — non-demo orgs/accounts are provisioned via Supabase Auth / seed script, while visitors use **Explore Live Demo**.
  - Isolated demo provisioning via Supabase Anonymous Auth + `POST /api/demo/create` + `POST /api/demo/reset` backed by a fast Postgres `seed_demo_workspace(...)` function.
  - Discreet top bar banner: `Demo workspace — All data is fictional` (flat bar, no pill styling), **Reset Demo** action, and a **Demo Role Switcher** (`Admin` / `HR Manager` / `Employee`) strictly restricted to `organizations.is_demo = true`.
  - Hosted Supabase deployment & CLI workflow: schema migrations and Storage bucket config are managed in `supabase/migrations/` and pushed to the user's hosted Supabase project via Supabase CLI (`npx supabase link` + `npx supabase db push`), with Anonymous Auth and Realtime enabled.
  - Rate limiting on demo creation/reset, per-workspace storage cap, and automatic cleanup of expired demo workspaces (>24h inactive).
- **Application Shell:**
  - Collapsible left sidebar with **only fully functional Milestone 1 routes** (zero dead links or placeholder pages):
    - *Workspace:* Overview (`/dashboard`), Employees (`/employees`), Onboarding (`/onboarding`), Documents (`/documents`)
    - *Insights:* Activity Logs (`/activity`)
    - *System:* Settings (`/settings` — Organization, Departments, Positions, Document Requirements, Appearance, Demo Reset), Help (`/help` — including **Behind the Product** engineering notes)
  - Sidebar footer: current workspace, user avatar initials, name, role, account menu, sign out.
  - Top bar: dynamic breadcrumbs, global search trigger (`Ctrl+K` / `Cmd+K` command palette querying real DB records), notification popover (real DB-backed notifications with unread count & mark-as-read), theme toggle (light/dark), profile menu, **Quick Create** dropdown (Add Employee, Start Onboarding, Upload Document).
- **Overview Dashboard (`/dashboard`):**
  - Header with personalized greeting, current date, date range selector (`7d`, `30d`, `90d`, `12m`), and working CSV/summary Export button.
  - 4 live DB-driven KPI cells (Total Employees, Active Onboarding, Pending Document Reviews, Employees on Leave) with previous-period deltas, subtle inline sparklines, and click-through to filtered views.
  - 5 Recharts visualizations driven by date range: Employee growth over time, Department distribution, Onboarding completion funnel, Leave trends, Document verification breakdown.
  - Live operational lists: Recent employee additions, Pending HR actions, Upcoming joining dates, Expiring documents, Recent activity timeline, Onboarding progress summary.
- **Employee Management (`/employees`) & Employee Profile (`/employees/[id]`):**
  - TanStack Table with server-side pagination, debounced search, multi-column filtering, sorting, column visibility, adjustable page size, row selection, bulk archive/status actions, formula-injection-safe CSV export, URL-synced filters, sticky header, horizontal scroll, saved filter preferences.
  - 4-step Add Employee wizard (Personal Info -> Employment Info -> Onboarding Requirements -> Review & Submit) with DB-backed draft saving (`employee_drafts`).
  - Intelligent Duplicate Prevention (exact block + soft warning panel + audited override).
  - Soft delete (Archive) and Restore with confirmation dialogs.
  - Full `/employees/[id]` profile with functional tabs: Overview, Documents, Onboarding, Leave (from seeded/real records), Tasks (onboarding tasks), Activity.
- **Onboarding Management (`/onboarding`):**
  - Dual views: **Kanban Board** (`@dnd-kit/core`) across all 8 stages (`Application Received`, `Employee Details`, `Documents Pending`, `Documents Under Review`, `Verification Complete`, `Account Setup`, `Ready to Join`, `Completed`) AND **Table View** with stage tabs and live counts.
  - Server-enforced stage transition rules (blocking invalid transitions with exact missing document/step explanations).
  - Large slide-over **Onboarding Workspace** with employee details, interactive checklist, inline document upload, approve/reject controls, internal notes, onboarding task completion, activity timeline, next-available-action CTA, and audited workflow reopening.
  - Summary rollup fields maintained transactionally in PostgreSQL + reconciliation function.
- **Dynamic Document Requirements & Document Management (`/documents`):**
  - Position-based templates (Software Engineer, Driver, Finance Executive, Sales Representative, Intern), admin CRUD in `/settings`, custom employee-specific requirements, and non-destructive recalculation on position change.
  - Drag-and-drop multi-upload (PDF, PNG, JPG, JPEG; max 5 MB; server-side MIME + magic-byte + size validation), private Supabase Storage signed URLs, version history, rename, replace, archive, download, search, categorization, and expiration tracking.
  - Approval/rejection workflow (with rejection reasons) automatically triggering onboarding checklist & stage recalculation.
  - **Signature Split-Screen Document Viewer:** zoom, fit-to-width, page navigation, rotation, fullscreen, metadata, employee details, approve/reject controls, keyboard shortcuts, and desktop split-screen alongside the employee's verification checklist.
- **Verification & Deployment Readiness:**
  - Unit tests (Vitest), integration tests against hosted Supabase, Playwright E2E tests (desktop + mobile), `.env.example`, deployment/setup README, clean `lint` / `typecheck` / `test` / `build`.

### Milestone 2 (Deferred — Next Spec After M1 Ships)
- Full Leave Management module (`/leave` request form, calendar, working-day/holiday engine, atomic approval RPC).
- Standalone HR Task Management (`/tasks` full workspace, comments, filters).
- Workflow Automation Engine UI (`/settings/automations`, rule toggles, execution logs, Run Now trigger).
- Reports & Analytics (`/reports` custom filtered reports + printable/PDF exports).
- Interactive Recruiter Guided Tour (`Explore Features`) and full Settings subpages (Leave Policies, Working Days, Holidays, Notification Preferences).
- *Note:* The database tables for Milestone 2 are created and seeded in Milestone 1 so Milestone 2 slots in cleanly without schema rewrites.

---

## 3. Goals, Non-Goals & Anti-Goals

### Goals
- Commercial B2B SaaS quality (Linear, Attio, Stripe Dashboard, Rippling density and polish).
- Every visible control backed by real Supabase PostgreSQL / Auth / Storage queries — zero mocked stats, zero `localStorage` backend fakes, zero random numbers during render.
- Fast parallelized implementation with strict per-slice automated and reviewer validation gates.

### Non-Goals (for Milestone 1)
- Marketing landing page (root `/` redirects authenticated users to `/dashboard` and unauthenticated visitors to `/login`, where **Explore Live Demo** is one click away).
- Real third-party email/SMS sending (forgot-password uses Supabase Auth flow; notifications live in-app + Supabase Realtime).
- Uploading real PII/identity documents (demo clearly warns visitors to use sample/fictional files only).

### Anti-Goals (Strict Visual & Engineering Rejections)
- **NO pill badges** (`rounded-full` status pills or filter chips). Status indicators use a crisp `6px × 6px` colored square/dot next to plain sentence-case text, or sharp `4px`-radius hairline tags (`border`, neutral surface) where containment is needed.
- **NO glows or colored shadows** (`shadow-indigo-*`, radial glow backdrops, neon borders).
- **NO gradient backgrounds, gradient buttons, or gradient text.**
- **NO glassmorphism** (`backdrop-blur` translucent cards).
- **NO generic AI template chrome:** no tracked ALL-CAPS eyebrow labels above headings, no `A · B · C` middle-dot metadata strings, no `→` arrow suffixes appended to button labels, no emoji icons, no oversized KPI hero cards, no decorative illustrations.
- **NO N+1 API queries** per table row or per employee card.

---

## 4. Approaches Considered

### Approach A (Selected) — Hosted Supabase + Postgres-Native Invariants + Parallel Validated Feature Slices
- **Database:** Full 26-table normalized schema deployed to a hosted Supabase project via versioned SQL migrations (`supabase/migrations/`). Critical invariants live in PostgreSQL: partial unique indexes + `pg_trgm` fuzzy duplicate RPC, transactional onboarding rollup/transition functions, and a fast `seed_demo_workspace(org_id, user_id)` SQL function so demo provisioning runs in <1 second.
- **Execution:** Sequential Foundation (Next.js + tokens + DB schema/RLS/seed + Auth/Demo + App Shell), then **3 parallel vertical slices** (each with unit/integration tests, typecheck, lint, and a fresh reviewer gate), followed by integration, Playwright E2E, and production build verification.
- **Why chosen:** Gives strong backend engineering depth for recruiter review (SQL RPC transactions, `pg_trgm`, RLS isolation, sub-second demo creation) while allowing parallel development with zero merge-time rot.

### Approach B (Rejected) — TypeScript-Only Orchestration Over HTTP
- Runs demo seeding, duplicate detection, and onboarding rollups inside Next.js Route Handlers via sequential REST inserts using the service-role client.
- **Why rejected:** Seeding 120 employees + 200 documents over HTTP takes several seconds per demo visitor, and race conditions during concurrent employee creation or document approval are harder to enforce atomically than inside PostgreSQL transactions.

---

## 5. Frontend Design System (Two-Pass Plan & Self-Critique)

### Pass 1 — Compact Design Tokens

**Color System (Light / Dark):**

| Role | Light | Dark | Usage |
|---|---|---|---|
| `bg-canvas` | `#F7F8FA` | `#0F1115` | Main workspace backdrop |
| `bg-surface` | `#FFFFFF` | `#16181D` | Tables, panels, drawers, sidebar |
| `bg-subtle` | `#F1F2F6` | `#1C1F26` | Table headers, hover rows, input fills |
| `border-default` | `#E4E4E7` | `#272A33` | 1px structural dividers & borders |
| `text-primary` | `#171717` | `#F4F4F5` | Primary copy, values, active nav |
| `text-secondary` | `#71717A` | `#A1A1AA` | Metadata, table headers, secondary labels |
| `accent-primary` | `#5046E5` | `#6366F1` | Primary CTA, active focus ring, selected tab underline |
| `status-success` | `#15803D` | `#22C55E` | Approved, Active, Completed indicators |
| `status-warning` | `#B45309` | `#F59E0B` | Pending review, Expiring soon, Potential duplicate |
| `status-error` | `#B91C1C` | `#EF4444` | Rejected, Expired, Overdue, Blocked |

**Typography:**
- Primary UI & headings: **Geist** (`next/font/google`, weights 400, 500, 600).
- Identifiers & tabular data: **Geist Mono** for Employee IDs (`NS-1042`), document versions (`v2`), and keyboard shortcuts (`Ctrl K`). All metrics, dates, and table numbers use `tabular-nums`.
- Scale: Page title `20px / 600 / -0.02em`, Section heading `14px / 600`, Body/Table cell `13px / 400 / 1.45`, Meta/Label `12px / 500` (sentence case — never ALL-CAPS tracked eyebrows).

**Geometry & Spacing:**
- Base unit: `8px` grid (`4px` micro, `8px` tight, `16px` standard, `24px` section).
- Radii by hierarchy: `10px` modal/drawer containers, `8px` panels/tables/cards, `6px` buttons/inputs, `4px` micro-tags/checkboxes. Zero `rounded-full` pills (avatars use `6px` rounded squares with neutral initials, not generic pastel circles).
- Elevation: `shadow-none` on structural surfaces; `1px solid var(--border-default)` defines every boundary. Popovers/menus/modals use a subtle `0 4px 12px rgba(0,0,0,0.08)` border-backed elevation.

**Status Pattern (Zero Pills):**
- Inline dot + text: `[6px colored square] Pending review` (text in `#171717` / `#F4F4F5`, dot in semantic status color).
- Contained micro-tag (when needed in dense cards): `4px` radius, `1px solid` border, `2px 6px` padding, transparent or 6% tinted background, sentence case.

**ASCII Layout Wireframes:**

```text
1. LOGIN (/login) — Utilitarian centered workspace entry (left-aligned form inside 400px bordered panel)
+-------------------------------------------------------------------+
|  [■ HireFlow]                                           [Theme]   |
|                                                                   |
|                  +----------------------------------+             |
|                  | Sign in to HireFlow              |             |
|                  | Northstar Industries HR          |             |
|                  |                                  |             |
|                  | [ Explore Live Demo ] (Primary)  |             |
|                  | Instant isolated workspace,      |             |
|                  | 120 seeded employees, no signup. |             |
|                  |                                  |             |
|                  | -------- or sign in ------------ |             |
|                  | Work email                       |             |
|                  | [______________________________] |             |
|                  | Password               Forgot?   |             |
|                  | [_______________________][Show]  |             |
|                  | [ Sign in ]                      |             |
|                  +----------------------------------+             |
+-------------------------------------------------------------------+

2. APP SHELL + OVERVIEW (/dashboard) — Hairline-divided KPI strip + dense 2-col analytics
+------------+------------------------------------------------------+
| HireFlow   | Demo workspace (fictional data) | Role: Admin | Reset|
| Northstar  +------------------------------------------------------+
|            | Overview                  [Search Ctrl K] [+ Create] |
| Overview   +------------------------------------------------------+
| Employees  | Good afternoon, Sana   Tue, 22 Dec 2026 [Last 30d v] |
| Onboarding +--------------+--------------+--------------+---------+
| Documents  | Total        | Active       | Pending      | On      |
|            | Employees    | Onboarding   | Reviews      | Leave   |
| Activity   | 120   +4.2%  | 25    -2     | 18    +3     | 7   0%  |
|            +--------------+--------------+--------------+---------+
| Settings   | [Employee Growth Line]    | [Onboarding Funnel Bars] |
| Help       +---------------------------+--------------------------+
|            | [Department Distribution] | [Pending HR Actions]     |
| [SN] Sana  | [Doc Verification Status] | [Expiring Docs & Joins]  |
+------------+------------------------------------------------------+

3. SPLIT-SCREEN DOCUMENT VIEWER (/documents?preview=<id>)
+------------+---------------------------+--------------------------+
| Sidebar    | Document Viewer           | Verification Checklist   |
| (collapsed | [Zoom - 100% +][Fit][Rot] | Amina Tariq · NS-1084    |
|  on viewer)| [Pg 1/2]      [Fullscreen]| Software Engineer        |
|            +---------------------------+--------------------------+
|            |                           | Required Documents       |
|            |   [PDF / Image Canvas]    | [■] Identification  Appr |
|            |   DEMO WATERMARKED DOC    | [■] Resume          Pend |
|            |                           | [■] Offer Letter    Appr |
|            |                           | [■] NDA             Miss |
|            |                           +--------------------------+
|            |                           | Rejection note (if rej.) |
|            |                           | [____________________]   |
|            |                           | [Request change][Approve]|
+------------+---------------------------+--------------------------+
```

### Pass 2 — Self-Critique Against Anti-Slop Brief
Reviewing Pass 1 against generic AI SaaS defaults, I deliberately revised four common tells:
1. **KPI Cards -> Unified Bordered Metric Strip:** Instead of four floating rounded cards with drop shadows and giant tinted icon circles, the dashboard uses a single `8px`-radius white container split by `1px` vertical hairlines (`grid-cols-4 divide-x`), matching Stripe/Linear density.
2. **Status Pills -> Square-Dot + Plain Text:** Every status (`Active`, `Pending review`, `Expiring soon`, `Rejected`) drops `rounded-full` pills completely in favor of a `6px` semantic square marker + plain sentence-case text.
3. **Avatars -> Crisp `6px` Initials Squares:** Replaces generic bright rainbow circles with restrained neutral-tinted `6px` rounded squares (`#F1F2F6` fill, `1px solid #E4E4E7` border, `#171717` initials).
4. **Login Page -> Focused Single-Column Entry:** Cuts the cliché 50/50 gradient marketing split-screen; opens directly on a calm `#F7F8FA` canvas with a `1px`-bordered sign-in panel where **Explore Live Demo** is primary and unmistakable.

---

## 6. Technical Architecture & Database Design

### Tech Stack (Pinned Compatible Versions)
- **Framework:** Next.js 15 (App Router, React 19, TypeScript strict mode)
- **Styling & UI:** Tailwind CSS v4 (or v3.4 if shadcn CLI prefers — builder locks exact compatible shadcn/ui + Tailwind combo at init), `lucide-react`, `sonner`, `motion` (sparingly for drawer/dialog transitions only, respecting `prefers-reduced-motion`).
- **Data & Tables:** `@supabase/supabase-js`, `@supabase/ssr`, `@tanstack/react-query`, `@tanstack/react-table`, `@dnd-kit/core`, `@dnd-kit/sortable`, `recharts`, `react-hook-form`, `zod`, `date-fns`.
- **PDF Viewing & Demo PDF Generation:** `pdfjs-dist` (lazy-loaded client component for canvas zoom/page/rotate rendering) + pure-JS minimal PDF generator (`pdf-lib` in seed script) to generate local watermarked fictional DEMO PDFs stored in Supabase Storage.
- **Testing:** Vitest + Testing Library (unit & integration), Playwright (E2E desktop + mobile).

### Database Schema (All 26 Tables Created in `supabase/migrations/`)
1. `organizations` (`id`, `name`, `slug`, `is_demo`, `expires_at`, `settings jsonb`, `created_at`, `updated_at`)
2. `profiles` (`id` -> `auth.users`, `full_name`, `email`, `avatar_url`, `created_at`, `updated_at`)
3. `organization_members` (`id`, `organization_id`, `user_id`, `role` [`admin`, `hr_manager`, `employee`], `employee_id`, `created_at`)
4. `departments` (`id`, `organization_id`, `name`, `code`, `head_employee_id`, `created_at`, `updated_at`)
5. `positions` (`id`, `organization_id`, `department_id`, `title`, `level`, `created_at`, `updated_at`)
6. `employees` (`id`, `organization_id`, `employee_code`, `first_name`, `last_name`, `full_name` generated column, `email`, `normalized_email` generated `lower(trim(email))`, `phone`, `normalized_phone`, `city`, `country`, `office_location`, `avatar_url`, `department_id`, `position_id`, `manager_id`, `employment_type` [`full_time`, `part_time`, `contract`, `intern`], `work_arrangement` [`onsite`, `hybrid`, `remote`], `joining_date`, `employment_status` [`onboarding`, `active`, `on_leave`, `inactive`, `archived`], `deleted_at`, `created_at`, `updated_at`)
7. `employee_drafts` (`id`, `organization_id`, `created_by`, `step`, `payload jsonb`, `updated_at`)
8. `onboarding_records` (`id`, `organization_id`, `employee_id`, `assigned_hr_id`, `current_stage`, `start_date`, `due_date`, `completed_at`, `reopened_count`, `required_document_count`, `approved_document_count`, `total_step_count`, `completed_step_count`, `total_task_count`, `completed_task_count`, `progress_percentage`, `internal_notes`, `last_status_update`, `archived_at`, `created_at`, `updated_at`)
9. `onboarding_steps` (`id`, `organization_id`, `onboarding_id`, `step_key`, `title`, `stage`, `is_required`, `is_completed`, `completed_at`, `completed_by`, `sort_order`)
10. `document_types` (`id`, `organization_id`, `name`, `category`, `description`, `is_mandatory_default`, `requires_expiration`, `default_expiry_warning_days`, `created_at`)
11. `position_document_requirements` (`id`, `organization_id`, `position_id`, `document_type_id`, `is_mandatory`, `requires_expiration`)
12. `employee_document_requirements` (`id`, `organization_id`, `employee_id`, `document_type_id`, `is_mandatory`, `requires_expiration`, `is_active`, `source` [`position_template`, `custom`], `created_at`)
13. `employee_documents` (`id`, `organization_id`, `employee_id`, `document_type_id`, `title`, `status` [`missing`, `uploaded`, `pending_review`, `approved`, `rejected`, `expiring_soon`, `expired`], `current_version_id`, `expires_at`, `archived_at`, `created_at`, `updated_at`)
14. `document_versions` (`id`, `organization_id`, `document_id`, `version_number`, `file_name`, `storage_path`, `mime_type`, `file_size_bytes`, `uploaded_by`, `created_at`)
15. `document_reviews` (`id`, `organization_id`, `document_id`, `version_id`, `reviewer_id`, `decision` [`approved`, `rejected`, `replacement_requested`], `reason`, `created_at`)
16. `leave_types` (`id`, `organization_id`, `name`, `default_days`, `is_paid`)
17. `leave_balances` (`id`, `organization_id`, `employee_id`, `leave_type_id`, `year`, `allocated_days`, `used_days`, `remaining_days`)
18. `leave_requests` (`id`, `organization_id`, `employee_id`, `leave_type_id`, `start_date`, `end_date`, `working_days`, `status`, `reason`, `reviewed_by`, `rejection_reason`, `created_at`)
19. `holidays` (`id`, `organization_id`, `name`, `holiday_date`, `is_recurring`)
20. `tasks` (`id`, `organization_id`, `employee_id`, `onboarding_id`, `assignee_id`, `title`, `description`, `status` [`todo`, `in_progress`, `completed`, `blocked`], `priority` [`low`, `medium`, `high`, `urgent`], `due_date`, `completed_at`, `created_at`, `updated_at`)
21. `task_comments` (`id`, `organization_id`, `task_id`, `author_id`, `body`, `created_at`)
22. `notifications` (`id`, `organization_id`, `user_id`, `type`, `title`, `body`, `entity_type`, `entity_id`, `read_at`, `created_at`)
23. `activity_logs` (`id`, `organization_id`, `actor_id`, `actor_name`, `action`, `entity_type`, `entity_id`, `previous_values jsonb`, `updated_values jsonb`, `metadata jsonb`, `created_at`)
24. `automation_rules` (`id`, `organization_id`, `rule_key`, `name`, `trigger_event`, `action_description`, `is_enabled`, `is_essential`, `created_at`)
25. `automation_executions` (`id`, `organization_id`, `rule_id`, `idempotency_key`, `status` [`success`, `failed`, `skipped`], `payload jsonb`, `error_message`, `executed_at`)
26. `demo_workspaces` (`id`, `organization_id`, `owner_user_id`, `storage_bytes_used`, `storage_limit_bytes`, `last_active_at`, `expires_at`, `created_at`)

### Key Database Constraints, Indexes, State Machines & RPCs
- **Duplicate Uniqueness & Archived Handling:**
  - Partial unique indexes on `employees(organization_id, normalized_email) WHERE deleted_at IS NULL` and `employees(organization_id, employee_code) WHERE deleted_at IS NULL`.
  - Duplicate checking runs on **both** employee creation (`POST /api/employees`) and employee editing (`PATCH /api/employees/[id]`, excluding `p_exclude_id`), with the same audited override contract (`override_reason` logged to `activity_logs`).
  - Matching **archived** employees (`deleted_at IS NOT NULL`) do not hard-block; `check_employee_duplicates` returns them as a soft warning (`is_archived: true`) with a **Restore Archived Profile** action alongside **View Existing Profile**.
- **Fuzzy Search:** `pg_trgm` extension + GIN index on `employees(full_name gin_trgm_ops)` and B-tree index on `employees(organization_id, normalized_phone)`.
- **Performance Indexes:** Composite indexes on `(organization_id, employment_status, deleted_at)`, `(organization_id, department_id)`, `onboarding_records(organization_id, current_stage)`, `employee_documents(organization_id, employee_id, status)`, `activity_logs(organization_id, created_at DESC)`, `notifications(organization_id, user_id, read_at)`.
- **RBAC Permission Matrix & RLS Isolation:**
  - Every workspace table enforces `organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())`, plus role-aware policies enforced in both PostgreSQL RLS and server API handlers:
    - **`admin`**: Full access across employees (create/edit/archive/restore), onboarding (transition/reopen), document reviews, all `/activity` logs, and all `/settings` (including Organization info, Departments, Positions, Document Requirements, Appearance, Demo Reset).
    - **`hr_manager`**: Full access to employees (create/edit/archive/restore), onboarding (transition/reopen), and document reviews; **Limited `/settings`** (can edit Departments, Positions, Document Requirements, Appearance, Demo Reset; cannot edit Organization profile/security settings); **Limited `/activity`** (sees operational HR events for employees, onboarding, documents, leave, tasks; excludes `organization` / `role_change` system events).
    - **`employee`**: Self-service scoped strictly to their linked `organization_members.employee_id`. Can view/edit own contact info on `/employees/[own_id]`, view own onboarding checklist, upload/replace own documents on `/documents` (cannot approve/reject), and manage Personal Profile + Appearance in `/settings`. Sidebar hides `/activity` and admin `/settings` tabs; direct URL access to other employees, `/activity`, or admin `/settings` returns `403` / redirects to own profile.
  - **Demo Role Switcher Binding:** `seed_demo_workspace` binds the demo visitor's `organization_members.employee_id` to a dedicated seeded employee in active onboarding (`Amina Tariq`, Software Engineer in `Documents Under Review` with both approved and missing documents) so switching to `Employee` immediately shows a live self-service workflow.
  - `activity_logs` forbids `UPDATE` and `DELETE` via RLS for all authenticated users.
- **Onboarding 8-Stage State Machine & Rollup Formula:**
  - Canonical stages: `application_received` -> `employee_details` -> `documents_pending` -> `documents_under_review` -> `verification_complete` -> `account_setup` -> `ready_to_join` -> `completed`.
  - Default `onboarding_steps` created per onboarding record:
    - `employee_details`: Confirm personal & employment details (`is_required: true`)
    - `documents_pending`: Collect required position documents (`is_required: true`)
    - `verification_complete`: HR document verification sign-off (`is_required: true`)
    - `account_setup`: Provision company email, assign laptop, grant software access (`is_required: true`)
    - `ready_to_join`: Schedule Day-1 orientation & notify manager (`is_required: true`)
  - **Transition rules enforced in `transition_onboarding_stage`:**
    - Moving forward to `documents_pending` requires `department_id`, `position_id`, and `joining_date` populated.
    - Moving forward to `documents_under_review` requires at least 1 mandatory document uploaded (`pending_review` or `approved`/`expiring_soon`).
    - Moving forward to `verification_complete`, `account_setup`, `ready_to_join`, or `completed` **strictly requires** 100% of active mandatory `employee_document_requirements` to have a valid `approved` or `expiring_soon` document (zero `missing`, `pending_review`, `rejected`, or `expired`).
    - Moving forward to `ready_to_join` additionally requires all `account_setup` required steps completed.
    - Moving to `completed` requires all required `onboarding_steps` AND all onboarding-linked `tasks` completed, plus 100% valid mandatory documents; atomically sets `completed_at = now()` and `employees.employment_status = 'active'`.
    - Skipping intermediate stages forward is allowed **only** when all prerequisite gates up to the target stage are satisfied (otherwise rejected with an exact list of missing items).
    - Moving backward across non-completed stages (`application_received`..`ready_to_join`) is allowed for `admin`/`hr_manager` and audited in `activity_logs`.
    - Dragging out of `completed` is blocked; reopening requires the explicit **Reopen Onboarding** action (`admin`/`hr_manager`, requires `reopen_reason`), increments `reopened_count`, sets `completed_at = NULL`, reverts `employees.employment_status` from `active` to `onboarding`, moves to the chosen target stage (default `verification_complete` or `documents_pending`), and logs the transition.
  - **Progress calculation (`recalculate_onboarding_summary`):**
    - `progress_percentage = ROUND(((approved_document_count + completed_step_count + completed_task_count)::numeric / GREATEST(1, required_document_count + total_step_count + total_task_count)) * 100)`.
    - **Compliance loss behavior:** If a mandatory document is rejected/expired or a position change adds a new mandatory document while `current_stage` is `verification_complete`, `account_setup`, or `ready_to_join`, `recalculate_onboarding_summary` automatically regresses `current_stage` to `documents_pending` and writes an activity log entry. If `current_stage` is already `completed`, the employee remains `active`/`completed` and a compliance warning surfaces on Dashboard, Documents, and Profile.
- **Document Status Lifecycle & Expiry Rules:**
  - **Pre-materialized missing rows:** Whenever `employee_document_requirements` are generated (at onboarding start or position change), missing mandatory requirements are pre-materialized as `employee_documents` rows with `status = 'missing'` (one active document per `(employee_id, document_type_id)` where `archived_at IS NULL`; prior uploaded/approved docs from an old position are preserved intact and never deleted).
  - **Upload -> Pending Review:** Uploading a file (or uploading a replacement version) transitions `employee_documents.status` directly to `pending_review`.
  - **Review Decisions:** `approved` -> sets `status = 'approved'` (or `'expiring_soon'` if `expires_at` is within `default_expiry_warning_days`, default 30 days); `rejected` -> sets `status = 'rejected'` with required `reason`; `replacement_requested` -> sets `status = 'rejected'` and records `decision = 'replacement_requested'` in `document_reviews` + notifies employee/HR that a new version is needed.
  - **Expiry Compliance:** `expiring_soon` still counts toward `approved_document_count` (compliant with warning); `expired` (`expires_at < CURRENT_DATE`) revokes compliance and is excluded from `approved_document_count`.
- **Storage Isolation:** Private bucket `employee-documents`, path convention `{organization_id}/{employee_id}/{document_id}/v{n}-{safe_filename}`. Storage RLS checks `organization_members` on the first path segment (`(storage.foldername(name))[1]`). Shared demo template files live under `demo-templates/` (read-only for authenticated users) and user uploads write into the visitor's `{organization_id}/` prefix. Downloads/previews use short-lived server-generated signed URLs (5 minutes).
- **SQL RPC Functions:**
  - `check_employee_duplicates(p_org_id, p_email, p_phone, p_employee_code, p_full_name, p_exclude_id)` -> returns exact active matches (`blocking: true`), archived matches (`blocking: false`, `is_archived: true`), and fuzzy name / normalized phone matches (`blocking: false`, `matched_fields[]`).
  - `recalculate_onboarding_summary(p_onboarding_id)` & `reconcile_onboarding_summaries(p_org_id)`.
  - `transition_onboarding_stage(p_onboarding_id, p_target_stage, p_actor_id, p_reopen_reason)`.
  - `seed_demo_workspace(p_org_id, p_owner_user_id)` -> seeds deterministic, date-relative Northstar Industries dataset (120 employees with Pakistani + international fictional names, 8 departments, 15 positions, 25 active onboarding records, ~200 documents, 60 tasks, 3 months leave history, 150 activity logs, 15 notifications, 12 automation executions) including all **8 explicit demo test scenarios**:
    1. **Missing documents:** Employee in `Documents Pending` missing mandatory NDA & Offer Letter (`Bilal Mahmood`, Software Engineer).
    2. **Expired documentation:** Employee with an expired Driving License (`Kamran Siddiqui`, Driver, `expires_at = CURRENT_DATE - 12`).
    3. **Awaiting final approval:** Employee in `Documents Under Review` with all mandatory docs uploaded and awaiting HR review (`Amina Tariq`, Software Engineer — also bound as the Demo Role Switcher's `Employee` persona).
    4. **Ready to join:** Employee in `Ready to Join` with 100% approved docs & completed setup steps (`Hannah Lindholm`, Product Designer, joining in 3 days).
    5. **Pending leave:** Active employee with a pending Annual Leave request (`Usman Qureshi`, Finance Executive).
    6. **Overdue onboarding tasks:** Employee in `Account Setup` with 2 overdue IT/HR onboarding tasks (`Sofia Alvarez`, Sales Representative).
    7. **Archived employee eligible for restoration:** Soft-deleted employee (`deleted_at IS NOT NULL`) who can be restored from `/employees` or surfaced as an archived duplicate warning (`Tariq Javed`, Operations).
    8. **Potential duplicate warning trigger:** Active employee (`Zainab Farooq`, phone `+92-300-5550192`, email `zainab.farooq@northstar-demo.io`) documented in Help / seeded so typing a similar name (`Zainab Faruq`) or matching phone immediately triggers the soft duplicate warning panel.
  - `cleanup_expired_demo_workspaces()` -> deletes expired `demo_workspaces` and cascades their `organizations` rows (invoked opportunistically on `POST /api/demo/create` and callable via cron/endpoint).

### Security & Demo Guardrails
- `SUPABASE_SERVICE_ROLE_KEY` is strictly server-only (`src/lib/supabase/admin.ts` with `import 'server-only'`).
- Demo role switcher (`POST /api/demo/switch-role`) verifies `organizations.is_demo = true` and `demo_workspaces.owner_user_id = auth.uid()` on the server before updating `organization_members.role`; permanently rejects non-demo orgs with HTTP `403`.
- In-memory + DB-backed IP/session rate limiting on `/api/demo/create` (max 5 creations/hour/IP) and `/api/demo/reset` (max 10 resets/hour/session).
- Demo storage quota capped at 25 MB per demo workspace, enforced before upload in `POST /api/documents`.
- CSV exports prefix any cell starting with `=`, `+`, `-`, `@`, `\t`, `\r` with a single quote (`'`) to prevent spreadsheet formula injection.

---

## 7. Parallel Vertical-Slice Execution & Validation Plan

To maximize build speed while preventing unverified "garbage" output, execution follows strict gated phases:

1. **Wave 1 — Shared Foundation (Sequential, Single Source of Truth):**
   - Initialize git repo + Next.js 15 + TypeScript strict + Tailwind + shadcn/ui tokens (anti-AI-slop theme verified).
   - Write complete SQL migrations, RLS policies, SQL RPCs, and local watermarked DEMO PDF asset generator (`scripts/generate-demo-pdfs.ts`).
   - Push migrations to hosted Supabase (using user's hosted project env vars), verify schema & `seed_demo_workspace` RPC live.
   - Implement Auth (`/login`, middleware, Supabase server/client/admin helpers), Demo API (`/api/demo/create`, `/api/demo/reset`, `/api/demo/switch-role`), App Shell (Sidebar, Topbar, Demo Banner, Theme Switcher, Quick Create).
   - **Gate 1:** `npm run typecheck`, `npm run lint`, `npm run build`, live `/login` + Explore Live Demo smoke check.

2. **Wave 2 — Three Parallel Vertical Slices (Independent Feature Subagents):**
   - **Slice A — Overview Dashboard, Command Palette & Notifications:** `/dashboard` (KPI strip, 5 Recharts visualizations with date-range queries, operational lists, CSV export), `Ctrl+K` Command Palette (`/api/search`), Notification popover (`/api/notifications`), unit tests.
   - **Slice B — Employees, Duplicate Prevention & Profile:** `/employees` (TanStack Table, URL filters, saved preferences, bulk actions, safe CSV export, archive/restore), 4-step Add Employee wizard + drafts, live Duplicate Detection (`/api/employees/check-duplicates` + exact block + soft warning + audited override), `/employees/[id]` (all 6 tabs), unit + integration tests.
   - **Slice C — Onboarding Workflow, Documents, Viewer & Supporting Pages:** `/onboarding` (Kanban with `@dnd-kit`, Table view with stage tabs, slide-over Onboarding Workspace, stage transition enforcement + reopen), `/documents` (drag-drop multi-upload with server validation, versions, approve/reject, **Split-Screen Document Viewer**), `/activity` (filtered audit log), `/settings` (Org, Departments, Positions, Document Requirements, Appearance, Demo Reset), `/help` (**Behind the Product**), unit + integration tests.
   - **Gate 2 (Per Slice):** Each subagent must pass `npm run typecheck`, `npm run lint`, and its slice's Vitest tests, followed by a fresh **Code & Visual-Discipline Reviewer** subagent checking spec compliance, zero N+1 queries, and zero AI-slop styling (no pills/glows/gradients) before Wave 3.

3. **Wave 3 — Integration, Verification & Polish:**
   - Wire cross-slice links (KPI cards -> filtered views, Quick Create -> modals/routes, Employee Profile -> Document Viewer & Onboarding Workspace).
   - Run `/graphify` on the codebase to verify module boundaries and surface any circular dependencies.
   - Run full test pyramid: `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, and **Playwright E2E suite** (desktop 1440px + mobile 390px) covering: Explore Demo -> Create Employee -> Trigger Duplicate -> Upload Sample PDF -> Approve Document -> Complete Onboarding -> Search -> Export CSV -> Switch Demo Role -> Reset Demo.
   - Optional `/code-to-design` capture into Stitch for visual polish review.
   - Final README with architecture overview, ER diagram, API docs, and Vercel + Supabase deployment steps.

---

## 8. Design Calls & What's Left to the Builder

### Design Calls Made Here (Confirm or Override)
- **Milestone 1 sidebar scope:** Only fully working Milestone 1 routes appear in the sidebar (`Overview`, `Employees`, `Onboarding`, `Documents`, `Activity Logs`, `Settings`, `Help`). `Leave`, `Tasks`, `Reports`, and `Automations` join the sidebar in Milestone 2 so there are zero stub/dead pages in Milestone 1 (while seeded leave & tasks data still powers Dashboard KPIs/charts and Employee Profile tabs).
- **Onboarding state & compliance regression:** Uploading a file goes straight to `pending_review`; `expiring_soon` remains compliant while `expired` revokes compliance; losing doc compliance mid-onboarding (`verification_complete`..`ready_to_join`) auto-regresses to `documents_pending` (audited), whereas already-`completed` active employees show a compliance warning without silently demoting them.
- **Missing documents:** Pre-materialized as `status = 'missing'` rows in `employee_documents` when requirements are created/recalculated so queries and filters stay fast and indexed without deleting prior uploaded history.
- **Archived duplicates:** Soft-deleted employees trigger a non-blocking duplicate warning with a **Restore Archived Profile** option rather than a hard block.
- **Demo persona & PDFs:** Demo Role Switcher's `Employee` persona binds to `Amina Tariq` (active onboarding); watermarked fictional sample PDFs are stored once under `demo-templates/` so demo provisioning takes <1s.
- **Non-demo auth & root route:** No public `/signup` in Milestone 1 (includes `/reset-password` callback for Forgot Password); `/` redirects to `/dashboard` or `/login`.

### Left to the Builder (During Planning & Implementation)
- Exact shadcn/ui primitive composition and folder layout within the spec's `src/features/` structure.
- Exact Recharts chart styling and responsive breakpoints within the defined palette and spacing grid.
- Exact rate-limiter storage implementation (Postgres table or Upstash-optional fallback with Postgres default so zero extra third-party accounts are needed).
- Exact Playwright fixture helpers and test selectors (`data-testid` attributes).
