"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Database,
  FileCheck2,
  GitBranch,
  Layers,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { StatusIndicator } from "@/components/shared/status-indicator";

const DEMO_SCENARIOS = [
  {
    name: "Bilal Mahmood",
    code: "NS-1001",
    role: "Active employee - duplicate detection baseline",
    tryThis:
      "Open Add Employee and enter bilal.mahmood@northstar-demo.io or Bilal M. to see exact-email blocking and fuzzy trigram warnings.",
    href: "/employees?search=Bilal+Mahmood",
  },
  {
    name: "Kamran Siddiqui",
    code: "NS-1002",
    role: "Archived employee - restore vs. re-create flow",
    tryThis:
      "Test entering his email in Add Employee to see the non-blocking archived match with one-click Restore.",
    href: "/employees?search=Kamran+Siddiqui",
  },
  {
    name: "Amina Tariq",
    code: "NS-1003",
    role: "Employee self-service persona (Documents Under Review)",
    tryThis:
      "Switch the demo role selector in the top bar to Employee to verify RLS scopes every query strictly to Amina Tariq.",
    href: "/onboarding",
  },
  {
    name: "Hannah Lindholm",
    code: "NS-1004",
    role: "Compliance-blocked onboarding (Documents Pending)",
    tryThis:
      "Drag Hannah's card to Verification Complete on the Kanban board to see the Postgres RPC block with exact missing documents.",
    href: "/onboarding",
  },
  {
    name: "Usman Qureshi",
    code: "NS-1005",
    role: "Account Setup stage - compliance regression test",
    tryThis:
      "Reject one of Usman's mandatory documents in the Split-Screen Viewer to see his onboarding regress to Documents Pending.",
    href: "/documents",
  },
  {
    name: "Sofia Alvarez",
    code: "NS-1006",
    role: "Expiring Soon compliance document",
    tryThis:
      "Filter Documents by Expiring Soon to inspect her upcoming work permit renewal and preview it in split-screen mode.",
    href: "/documents",
  },
  {
    name: "Tariq Javed",
    code: "NS-1007",
    role: "Expired compliance document",
    tryThis:
      "Filter Documents by Expired to see automatic status computation and upload a replacement version.",
    href: "/documents",
  },
  {
    name: "Zainab Farooq",
    code: "NS-1008",
    role: "Completed onboarding - active stability & audited Reopen",
    tryThis:
      "Open Zainab's onboarding workspace to test that Completed records cannot be dragged backward without an audited Reopen reason.",
    href: "/onboarding",
  },
] as const;

const ARCHITECTURE_SECTIONS = [
  {
    icon: ShieldCheck,
    title: "Duplicate Employee Prevention",
    summary:
      "Combines PostgreSQL partial unique indexes with real-time fuzzy matching.",
    points: [
      "Active records enforce uniqueness on (organization_id, normalized_email) and (organization_id, employee_code) using partial unique indexes WHERE deleted_at IS NULL, allowing archived records to coexist cleanly.",
      "The check_employee_duplicates SQL RPC normalizes email, phone digits, and employee code while using pg_trgm similarity(lower(full_name), lower(query)) >= 0.45 backed by a GIN trigram index.",
      "Matches return blocking vs. non-blocking flags so the UI blocks active exact collisions while offering a direct Restore path for archived matches.",
    ],
  },
  {
    icon: GitBranch,
    title: "Onboarding State Machine & Compliance Integrity",
    summary:
      "All 8 onboarding stages are enforced transactionally inside PostgreSQL RPCs.",
    points: [
      "transition_onboarding_stage locks the onboarding_records and employees rows with FOR UPDATE before evaluating stage gates: employment details, uploaded docs, 100% compliant mandatory documents, Account Setup steps, and onboarding tasks.",
      "recalculate_onboarding_summary atomically refreshes document expiry statuses, recomputes progress %, auto-advances document stages, and regresses verification_complete / account_setup / ready_to_join records back to documents_pending if a mandatory document becomes non-compliant.",
      "Completed employees remain active even if a document later expires; moving back from completed requires an explicit Reopen action with a mandatory reason recorded in activity_logs.",
    ],
  },
  {
    icon: FileCheck2,
    title: "Document Security, Magic-Byte Validation & Split-Screen Viewer",
    summary:
      "Private storage bucket with server-side binary inspection and immutable versions.",
    points: [
      "Uploads are inspected server-side for PDF (%PDF-), PNG (8-byte header), and JPEG (FF D8 FF) magic bytes and capped at 5 MB per file (plus a 25 MB per-workspace demo quota) before writing to the private employee-documents bucket.",
      "Replacing a document appends a new row to document_versions without overwriting prior storage paths, preserving full version history.",
      "Previews and downloads use 5-minute signed URLs gated by tenant and role RLS policies; PDFs render client-side with pdfjs-dist alongside the employee verification checklist.",
    ],
  },
  {
    icon: Layers,
    title: "Multi-Tenant Isolation & Role-Based Permissions",
    summary:
      "Row-Level Security across all 26 PostgreSQL tables plus server route guards.",
    points: [
      "Every table enables RLS using SECURITY DEFINER helper functions (auth_org_ids, auth_org_role, auth_org_employee_id, is_hr_or_admin) to avoid recursive policy lookups on organization_members.",
      "Admin has full workspace access; HR Manager has operational HR access excluding organization settings and system/role audit logs; Employee is strictly scoped to their own employee record, documents, and onboarding record.",
      "Demo workspaces are isolated per visitor in organizations (is_demo = true) with a 24-hour TTL and a one-click reset RPC that removes uploaded storage objects and re-seeds Northstar Industries.",
    ],
  },
  {
    icon: Database,
    title: "Indexing & Query Optimization",
    summary:
      "Composite tenant-first indexes and denormalized onboarding counters.",
    points: [
      "Hot query paths use tenant-scoped composite indexes (e.g., employees by organization/status/department, employee_documents by organization/status/expires_at, activity_logs by organization/created_at DESC).",
      "onboarding_records stores server-maintained summary counts (required_document_count, approved_document_count, completed_step_count, completed_task_count, progress_percentage) updated atomically by recalculate_onboarding_summary to keep Kanban and Dashboard queries fast without N+1 joins.",
      "Server-side pagination and filtering are used for employee lists, documents, and audit logs, with independent queries executed in parallel via Promise.all.",
    ],
  },
] as const;

export function HelpView() {
  return (
    <div className="space-y-8 max-w-5xl">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Help & Behind the Product
          </h1>
          <StatusIndicator tone="accent" label="Recruiter Guide" variant="tag" />
        </div>
        <p className="text-sm text-muted-foreground">
          Guided walkthrough of the Northstar Industries demo scenarios and the
          engineering architecture behind HireFlow.
        </p>
      </div>

      {/* Quick Start: 8 Seeded Demo Scenarios */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-accent" />
          <h2 className="text-base font-semibold text-foreground">
            Quick Start - 8 Seeded Demo Scenarios
          </h2>
        </div>
        <p className="text-sm text-muted-foreground">
          Each demo workspace is seeded with 120 fictional Northstar Industries
          employees, including these 8 curated profiles designed to test every
          workflow edge case:
        </p>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {DEMO_SCENARIOS.map((scenario) => (
            <div
              key={scenario.code}
              className="flex flex-col justify-between rounded-[8px] border border-border bg-surface p-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    {scenario.name}
                  </h3>
                  <span className="rounded-[4px] border border-border bg-subtle px-1.5 py-0.5 font-mono-tabular text-[11px] text-muted-foreground">
                    {scenario.code}
                  </span>
                </div>
                <p className="text-xs font-medium text-accent">
                  {scenario.role}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {scenario.tryThis}
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-border">
                <Link
                  href={scenario.href}
                  className="inline-flex items-center gap-1 text-xs font-medium text-foreground hover:text-accent"
                >
                  Open in workspace
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Behind the Product */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-foreground">
          Behind the Product - Architecture & Engineering Notes
        </h2>
        <div className="space-y-3">
          {ARCHITECTURE_SECTIONS.map((sec) => {
            const Icon = sec.icon;
            return (
              <div
                key={sec.title}
                className="rounded-[8px] border border-border bg-surface p-5 space-y-3"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-border bg-subtle text-foreground">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      {sec.title}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {sec.summary}
                    </p>
                  </div>
                </div>
                <ul className="space-y-1.5 pl-11 text-xs leading-relaxed text-muted-foreground list-disc">
                  {sec.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
