"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileCheck2,
  FileUp,
  Kanban,
  RotateCcw,
  ShieldAlert,
  UserPlus,
} from "lucide-react";
import { StatusIndicator } from "@/components/shared/status-indicator";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils/cn";

export interface GuidedTourStep {
  id: string;
  number: number;
  category: string;
  title: string;
  description: string;
  highlightLabel: string;
  highlightDetail: string;
  href: string;
  ctaLabel: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const TOUR_STEPS: readonly GuidedTourStep[] = [
  {
    id: "add-employee",
    number: 1,
    category: "Directory & Intake",
    title: "Add an Employee",
    description:
      "Walk through the multi-step employee creation wizard with server-backed draft auto-save, department and position assignment, and automatic role-based document requirements.",
    highlightLabel: "Try this flow",
    highlightDetail:
      "Launch the Add Employee wizard to create a new hire and watch their onboarding record and checklist provision automatically.",
    href: "/employees?action=new",
    ctaLabel: "Jump to Add Employee",
    icon: UserPlus,
  },
  {
    id: "detect-duplicate",
    number: 2,
    category: "Data Integrity",
    title: "Detect a Duplicate",
    description:
      "HireFlow runs real-time exact and fuzzy duplicate checks across email, phone, and name similarity before a duplicate employee record can enter the directory.",
    highlightLabel: "Seeded demo test",
    highlightDetail:
      "Try entering Zainab Farooq or Zainab Faruq in the employee wizard to trigger the live duplicate warning and inspect the match breakdown.",
    href: "/employees?action=new",
    ctaLabel: "Jump to Duplicate Check",
    icon: ShieldAlert,
  },
  {
    id: "upload-document",
    number: 3,
    category: "Compliance Vault",
    title: "Upload a Document",
    description:
      "Upload PDF or image compliance files with server-side magic-byte validation, automatic version numbering, and expiration date tracking.",
    highlightLabel: "What to inspect",
    highlightDetail:
      "Upload a new document or replacement version and observe the instant status transition into the HR verification queue.",
    href: "/documents?action=upload",
    ctaLabel: "Jump to Document Upload",
    icon: FileUp,
  },
  {
    id: "approve-document",
    number: 4,
    category: "HR Verification",
    title: "Approve a Document",
    description:
      "Review submitted files in the Split-Screen Viewer with inline PDF/image rendering on the left and verification controls, rejection reasons, and version history on the right.",
    highlightLabel: "Split-Screen Viewer",
    highlightDetail:
      "Select any pending document on /documents to approve, reject, or request a replacement with a permanent audit entry.",
    href: "/documents",
    ctaLabel: "Jump to Documents Viewer",
    icon: FileCheck2,
  },
  {
    id: "progress-onboarding",
    number: 5,
    category: "Onboarding Pipeline",
    title: "Progress Onboarding",
    description:
      "Manage candidates across the 8-stage Kanban board and dedicated onboarding workspace with stage-gate enforcement and real-time completion percentages.",
    highlightLabel: "Seeded candidates to inspect",
    highlightDetail:
      "Check Bilal Mahmood and Hannah Lindholm on /onboarding to test stage transitions, checklist steps, and document gate guards.",
    href: "/onboarding",
    ctaLabel: "Jump to Onboarding Board",
    icon: Kanban,
  },
  {
    id: "approve-leave",
    number: 6,
    category: "Leave Management",
    title: "Approve Leave",
    description:
      "Process time-off requests with overlap validation and atomic balance deduction inside a single PostgreSQL transaction so balances never drift.",
    highlightLabel: "Pending request ready",
    highlightDetail:
      "Review Usman Qureshi's pending leave request on /leave to test atomic approval and watch the remaining balance update immediately.",
    href: "/leave",
    ctaLabel: "Jump to Leave Management",
    icon: CalendarCheck,
  },
  {
    id: "automated-activity",
    number: 7,
    category: "Automation & Audit",
    title: "Review Automated Activity",
    description:
      "Execute scheduled HR automation rules on demand—such as expiry alerts, onboarding reminders, and overdue task escalations—and verify every action in the immutable audit log.",
    highlightLabel: "Trigger & verify",
    highlightDetail:
      "Click Run Now on /settings/automations, then open /activity to see the newly recorded automation runs and workspace audit trail.",
    href: "/settings/automations",
    ctaLabel: "Jump to Automations",
    secondaryHref: "/activity",
    secondaryLabel: "View Activity Log",
    icon: Activity,
  },
];

export interface GuidedTourProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialStep?: number;
}

export function GuidedTour({
  open,
  onOpenChange,
  initialStep = 0,
}: GuidedTourProps) {
  const router = useRouter();
  const [stepIndex, setStepIndex] = React.useState(() =>
    Math.min(Math.max(initialStep, 0), TOUR_STEPS.length - 1),
  );

  React.useEffect(() => {
    if (open) {
      setStepIndex(Math.min(Math.max(initialStep, 0), TOUR_STEPS.length - 1));
    }
  }, [open, initialStep]);

  const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  const StepIcon = step.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  function handleJump(href: string) {
    onOpenChange(false);
    router.push(href);
  }

  function handleRestart() {
    setStepIndex(0);
  }

  function handleSkipOrFinish() {
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl gap-5 p-6">
        <DialogHeader className="gap-2 pr-8">
          <div className="flex items-center justify-between gap-2">
            <StatusIndicator
              tone="accent"
              label={step.category}
              variant="tag"
            />
            <span className="tabular-nums text-xs font-medium text-muted-foreground">
              Step {step.number} of {TOUR_STEPS.length}
            </span>
          </div>

          {/* Flat 7-segment progress indicator */}
          <div
            role="tablist"
            aria-label="Tour steps"
            className="grid grid-cols-7 gap-1.5 pt-1"
          >
            {TOUR_STEPS.map((item, idx) => {
              const active = idx === stepIndex;
              const visited = idx < stepIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Step ${item.number}: ${item.title}`}
                  onClick={() => setStepIndex(idx)}
                  className={cn(
                    "h-1.5 rounded-[2px] transition-colors cursor-pointer",
                    active
                      ? "bg-accent"
                      : visited
                        ? "bg-foreground/45 hover:bg-foreground/70"
                        : "bg-border hover:bg-muted-foreground/40",
                  )}
                />
              );
            })}
          </div>

          <div className="flex items-start gap-3 pt-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-border bg-subtle text-foreground">
              <StepIcon className="h-4 w-4" />
            </div>
            <div className="flex flex-col gap-1">
              <DialogTitle className="text-base font-semibold text-foreground">
                {step.number}. {step.title}
              </DialogTitle>
              <DialogDescription className="text-sm leading-relaxed text-muted-foreground">
                {step.description}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Highlight callout */}
        <div className="rounded-[6px] border border-border bg-subtle/60 p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {step.highlightLabel}
          </div>
          <p className="mt-1 text-sm leading-relaxed text-foreground">
            {step.highlightDetail}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              variant="default"
              size="sm"
              onClick={() => handleJump(step.href)}
            >
              <span>{step.ctaLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
            {step.secondaryHref && step.secondaryLabel ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleJump(step.secondaryHref!)}
              >
                <span>{step.secondaryLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : null}
          </div>
        </div>

        {/* Footer navigation */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleSkipOrFinish}
              className="text-muted-foreground"
            >
              Skip
            </Button>
            {!isFirst ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleRestart}
                className="text-muted-foreground"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restart</span>
              </Button>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={isFirst}
              onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </Button>
            {isLast ? (
              <Button
                variant="default"
                size="sm"
                onClick={handleSkipOrFinish}
              >
                <span>Finish</span>
              </Button>
            ) : (
              <Button
                variant="default"
                size="sm"
                onClick={() =>
                  setStepIndex((prev) =>
                    Math.min(TOUR_STEPS.length - 1, prev + 1),
                  )
                }
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export interface ExploreFeaturesButtonProps {
  className?: string;
  label?: string;
}

export function ExploreFeaturesButton({
  className,
  label = "Explore Features",
}: ExploreFeaturesButtonProps) {
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setOpen(true)}
        className={cn("print:hidden", className)}
      >
        <Compass className="h-3.5 w-3.5 text-accent" />
        <span>{label}</span>
      </Button>
      <GuidedTour open={open} onOpenChange={setOpen} />
    </>
  );
}
