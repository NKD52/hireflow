import {
  ONBOARDING_STAGES,
  type DocumentStatus,
  type OnboardingStage,
  type OrgRole,
  type TaskStatus,
} from "@/types/domain";
import { isDocumentCompliant } from "@/lib/domain/document-expiry";

export interface OnboardingProgressCounts {
  requiredDocs: number;
  approvedDocs: number;
  totalSteps: number;
  completedSteps: number;
  totalTasks: number;
  completedTasks: number;
}

export interface MandatoryDocumentState {
  title: string;
  status: DocumentStatus;
}

export interface OnboardingStepState {
  title: string;
  stage: OnboardingStage;
  isCompleted: boolean;
}

export interface OnboardingTaskState {
  title: string;
  status: TaskStatus;
}

export interface StageTransitionInput {
  actorRole: OrgRole;
  currentStage: OnboardingStage;
  targetStage: OnboardingStage;
  hasEmploymentDetails: boolean;
  mandatoryDocuments: MandatoryDocumentState[];
  requiredSteps: OnboardingStepState[];
  onboardingTasks: OnboardingTaskState[];
  reopenReason?: string | null;
}

export type StageTransitionResult =
  | { allowed: true }
  | { allowed: false; reasons: string[] };

const STAGE_INDEX: Record<OnboardingStage, number> = ONBOARDING_STAGES.reduce(
  (acc, stage, index) => {
    acc[stage] = index;
    return acc;
  },
  {} as Record<OnboardingStage, number>
);

const COMPLIANCE_REGRESSIBLE_STAGES: ReadonlySet<OnboardingStage> = new Set([
  "verification_complete",
  "account_setup",
  "ready_to_join",
]);

export function calculateOnboardingProgress(
  counts: OnboardingProgressCounts
): number {
  const numerator =
    Math.max(0, counts.approvedDocs) +
    Math.max(0, counts.completedSteps) +
    Math.max(0, counts.completedTasks);
  const denominator = Math.max(
    1,
    Math.max(0, counts.requiredDocs) +
      Math.max(0, counts.totalSteps) +
      Math.max(0, counts.totalTasks)
  );
  const pct = Math.round((numerator / denominator) * 100);
  return Math.min(100, Math.max(0, pct));
}

export function resolveComplianceStage(
  currentStage: OnboardingStage,
  hasAllMandatoryDocsApproved: boolean
): OnboardingStage {
  if (!hasAllMandatoryDocsApproved && COMPLIANCE_REGRESSIBLE_STAGES.has(currentStage)) {
    return "documents_pending";
  }
  return currentStage;
}

export function evaluateStageTransition(
  input: StageTransitionInput
): StageTransitionResult {
  if (input.actorRole !== "admin" && input.actorRole !== "hr_manager") {
    return {
      allowed: false,
      reasons: ["Only Admin and HR Manager roles are authorized to transition onboarding stages."],
    };
  }

  if (input.currentStage === input.targetStage) {
    return { allowed: true };
  }

  // Reopening from completed requires explicit reason
  if (input.currentStage === "completed") {
    if (!input.reopenReason || input.reopenReason.trim().length === 0) {
      return {
        allowed: false,
        reasons: [
          "Completed onboarding records cannot be dragged backward. Use Reopen Onboarding with a required reason.",
        ],
      };
    }
    return { allowed: true };
  }

  const currentIdx = STAGE_INDEX[input.currentStage];
  const targetIdx = STAGE_INDEX[input.targetStage];

  // Moving backward across non-completed stages is allowed for admin / hr_manager
  if (targetIdx < currentIdx) {
    return { allowed: true };
  }

  // Forward transition checks - enforce all prerequisite gates up to targetStage
  const reasons: string[] = [];

  // Gate 1: documents_pending and beyond require employment details
  if (targetIdx >= STAGE_INDEX.documents_pending && !input.hasEmploymentDetails) {
    reasons.push(
      "Department, position, and joining date must be populated before moving to Documents Pending."
    );
  }

  // Gate 2: documents_under_review requires at least 1 mandatory document uploaded (if any mandatory docs exist)
  if (
    targetIdx >= STAGE_INDEX.documents_under_review &&
    targetIdx < STAGE_INDEX.verification_complete &&
    input.mandatoryDocuments.length > 0
  ) {
    const hasUploadedDoc = input.mandatoryDocuments.some(
      (doc) =>
        doc.status === "pending_review" ||
        doc.status === "uploaded" ||
        isDocumentCompliant(doc.status)
    );
    if (!hasUploadedDoc) {
      reasons.push(
        "At least one mandatory document must be uploaded before moving to Documents Under Review."
      );
    }
  }

  // Gate 3: verification_complete and beyond require 100% compliant mandatory documents
  if (targetIdx >= STAGE_INDEX.verification_complete) {
    const nonCompliantDocs = input.mandatoryDocuments.filter(
      (doc) => !isDocumentCompliant(doc.status)
    );
    if (nonCompliantDocs.length > 0) {
      const titles = nonCompliantDocs.map((d) => `${d.title} (${d.status})`).join(", ");
      reasons.push(`Mandatory documents not yet compliant: ${titles}.`);
    }
  }

  // Gate 4: ready_to_join and beyond require all account_setup required steps completed
  if (targetIdx >= STAGE_INDEX.ready_to_join) {
    const incompleteAccountSteps = input.requiredSteps.filter(
      (step) => step.stage === "account_setup" && !step.isCompleted
    );
    if (incompleteAccountSteps.length > 0) {
      const titles = incompleteAccountSteps.map((s) => s.title).join(", ");
      reasons.push(`Incomplete Account Setup steps: ${titles}.`);
    }
  }

  // Gate 5: completed requires all required steps AND all onboarding tasks completed
  if (targetIdx >= STAGE_INDEX.completed) {
    const incompleteSteps = input.requiredSteps.filter(
      (step) => step.stage !== "account_setup" && !step.isCompleted
    );
    if (incompleteSteps.length > 0) {
      const titles = incompleteSteps.map((s) => s.title).join(", ");
      reasons.push(`Incomplete required onboarding steps: ${titles}.`);
    }

    const incompleteTasks = input.onboardingTasks.filter(
      (task) => task.status !== "completed"
    );
    if (incompleteTasks.length > 0) {
      const titles = incompleteTasks.map((t) => t.title).join(", ");
      reasons.push(`Incomplete onboarding tasks: ${titles}.`);
    }
  }

  if (reasons.length > 0) {
    return { allowed: false, reasons };
  }

  return { allowed: true };
}
