import { describe, expect, it } from "vitest";
import {
  calculateOnboardingProgress,
  evaluateStageTransition,
  resolveComplianceStage,
  type StageTransitionInput,
} from "@/lib/domain/onboarding-rules";

function makeBaseInput(overrides: Partial<StageTransitionInput> = {}): StageTransitionInput {
  return {
    actorRole: "hr_manager",
    currentStage: "documents_under_review",
    targetStage: "verification_complete",
    hasEmploymentDetails: true,
    mandatoryDocuments: [
      { title: "Identification", status: "approved" },
      { title: "Offer Letter", status: "approved" },
      { title: "NDA", status: "expiring_soon" },
    ],
    requiredSteps: [
      { title: "Confirm personal & employment details", stage: "employee_details", isCompleted: true },
      { title: "Collect required position documents", stage: "documents_pending", isCompleted: true },
      { title: "HR document verification sign-off", stage: "verification_complete", isCompleted: true },
      { title: "Provision company email & laptop", stage: "account_setup", isCompleted: true },
      { title: "Schedule Day-1 orientation", stage: "ready_to_join", isCompleted: true },
    ],
    onboardingTasks: [
      { title: "Set up GitHub access", status: "completed" },
      { title: "Assign mentor", status: "completed" },
    ],
    ...overrides,
  };
}

describe("calculateOnboardingProgress", () => {
  it("computes rounded percentage across docs, steps, and tasks", () => {
    expect(
      calculateOnboardingProgress({
        requiredDocs: 4,
        approvedDocs: 2,
        totalSteps: 5,
        completedSteps: 3,
        totalTasks: 3,
        completedTasks: 1,
      })
    ).toBe(50);
  });

  it("guards against zero total items without NaN", () => {
    expect(
      calculateOnboardingProgress({
        requiredDocs: 0,
        approvedDocs: 0,
        totalSteps: 0,
        completedSteps: 0,
        totalTasks: 0,
        completedTasks: 0,
      })
    ).toBe(0);
  });

  it("clamps completed percentage to 100", () => {
    expect(
      calculateOnboardingProgress({
        requiredDocs: 3,
        approvedDocs: 3,
        totalSteps: 5,
        completedSteps: 5,
        totalTasks: 2,
        completedTasks: 2,
      })
    ).toBe(100);
  });
});

describe("resolveComplianceStage", () => {
  it("regresses verification_complete, account_setup, and ready_to_join to documents_pending on compliance loss", () => {
    expect(resolveComplianceStage("verification_complete", false)).toBe("documents_pending");
    expect(resolveComplianceStage("account_setup", false)).toBe("documents_pending");
    expect(resolveComplianceStage("ready_to_join", false)).toBe("documents_pending");
  });

  it("never demotes completed employees when compliance is lost", () => {
    expect(resolveComplianceStage("completed", false)).toBe("completed");
  });

  it("keeps earlier stages unchanged on compliance loss and keeps all stages unchanged when compliant", () => {
    expect(resolveComplianceStage("application_received", false)).toBe("application_received");
    expect(resolveComplianceStage("employee_details", false)).toBe("employee_details");
    expect(resolveComplianceStage("documents_pending", false)).toBe("documents_pending");
    expect(resolveComplianceStage("documents_under_review", false)).toBe("documents_under_review");
    expect(resolveComplianceStage("account_setup", true)).toBe("account_setup");
  });
});

describe("evaluateStageTransition", () => {
  it("blocks employee role from transitioning stages", () => {
    const res = evaluateStageTransition(makeBaseInput({ actorRole: "employee" }));
    expect(res.allowed).toBe(false);
    if (!res.allowed) {
      expect(res.reasons[0]).toMatch(/permission|authorized/i);
    }
  });

  it("blocks moving to documents_pending without employment details", () => {
    const res = evaluateStageTransition(
      makeBaseInput({
        currentStage: "employee_details",
        targetStage: "documents_pending",
        hasEmploymentDetails: false,
      })
    );
    expect(res.allowed).toBe(false);
    if (!res.allowed) {
      expect(res.reasons.join(" ")).toMatch(/department|position|joining date/i);
    }
  });

  it("blocks moving to documents_under_review when no mandatory document has been uploaded", () => {
    const res = evaluateStageTransition(
      makeBaseInput({
        currentStage: "documents_pending",
        targetStage: "documents_under_review",
        mandatoryDocuments: [
          { title: "NDA", status: "missing" },
          { title: "Offer Letter", status: "rejected" },
        ],
      })
    );
    expect(res.allowed).toBe(false);
    if (!res.allowed) {
      expect(res.reasons.join(" ")).toMatch(/at least one mandatory document/i);
    }
  });

  it("blocks verification_complete, account_setup, ready_to_join, and completed when mandatory docs are not compliant, listing exact titles", () => {
    const res = evaluateStageTransition(
      makeBaseInput({
        currentStage: "documents_under_review",
        targetStage: "verification_complete",
        mandatoryDocuments: [
          { title: "Identification", status: "approved" },
          { title: "NDA", status: "missing" },
          { title: "Driving License", status: "expired" },
          { title: "Offer Letter", status: "rejected" },
        ],
      })
    );
    expect(res.allowed).toBe(false);
    if (!res.allowed) {
      const joined = res.reasons.join(" ");
      expect(joined).toContain("NDA");
      expect(joined).toContain("Driving License");
      expect(joined).toContain("Offer Letter");
      expect(joined).not.toContain("Identification");
    }
  });

  it("blocks ready_to_join when account_setup steps are incomplete, listing exact step titles", () => {
    const res = evaluateStageTransition(
      makeBaseInput({
        currentStage: "account_setup",
        targetStage: "ready_to_join",
        requiredSteps: [
          { title: "Provision company email & laptop", stage: "account_setup", isCompleted: false },
          { title: "Schedule Day-1 orientation", stage: "ready_to_join", isCompleted: false },
        ],
      })
    );
    expect(res.allowed).toBe(false);
    if (!res.allowed) {
      expect(res.reasons.join(" ")).toContain("Provision company email & laptop");
    }
  });

  it("blocks completed when required steps or onboarding tasks remain incomplete", () => {
    const res = evaluateStageTransition(
      makeBaseInput({
        currentStage: "ready_to_join",
        targetStage: "completed",
        requiredSteps: [
          { title: "Schedule Day-1 orientation", stage: "ready_to_join", isCompleted: false },
        ],
        onboardingTasks: [
          { title: "Configure VPN credentials", status: "in_progress" },
        ],
      })
    );
    expect(res.allowed).toBe(false);
    if (!res.allowed) {
      const joined = res.reasons.join(" ");
      expect(joined).toContain("Schedule Day-1 orientation");
      expect(joined).toContain("Configure VPN credentials");
    }
  });

  it("allows moving to completed when all mandatory docs, required steps, and tasks are complete", () => {
    const res = evaluateStageTransition(
      makeBaseInput({
        currentStage: "ready_to_join",
        targetStage: "completed",
      })
    );
    expect(res).toEqual({ allowed: true });
  });

  it("allows backward movement across non-completed stages for hr_manager/admin", () => {
    const res = evaluateStageTransition(
      makeBaseInput({
        currentStage: "account_setup",
        targetStage: "documents_pending",
      })
    );
    expect(res).toEqual({ allowed: true });
  });

  it("blocks dragging out of completed without an explicit reopenReason, and allows it with one", () => {
    const blocked = evaluateStageTransition(
      makeBaseInput({
        currentStage: "completed",
        targetStage: "verification_complete",
      })
    );
    expect(blocked.allowed).toBe(false);
    if (!blocked.allowed) {
      expect(blocked.reasons.join(" ")).toMatch(/reopen/i);
    }

    const reopened = evaluateStageTransition(
      makeBaseInput({
        currentStage: "completed",
        targetStage: "verification_complete",
        reopenReason: "Audit found missing signature on NDA",
      })
    );
    expect(reopened).toEqual({ allowed: true });
  });
});
