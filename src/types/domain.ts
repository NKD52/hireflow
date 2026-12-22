export type OrgRole = "admin" | "hr_manager" | "employee";

export const ONBOARDING_STAGES = [
  "application_received",
  "employee_details",
  "documents_pending",
  "documents_under_review",
  "verification_complete",
  "account_setup",
  "ready_to_join",
  "completed",
] as const;

export type OnboardingStage = (typeof ONBOARDING_STAGES)[number];

export const ONBOARDING_STAGE_LABELS: Record<OnboardingStage, string> = {
  application_received: "Application Received",
  employee_details: "Employee Details",
  documents_pending: "Documents Pending",
  documents_under_review: "Documents Under Review",
  verification_complete: "Verification Complete",
  account_setup: "Account Setup",
  ready_to_join: "Ready to Join",
  completed: "Completed",
};

export type DocumentStatus =
  | "missing"
  | "uploaded"
  | "pending_review"
  | "approved"
  | "rejected"
  | "expiring_soon"
  | "expired";

export type DocumentReviewDecision =
  | "approved"
  | "rejected"
  | "replacement_requested";

export type EmploymentStatus =
  | "onboarding"
  | "active"
  | "on_leave"
  | "inactive"
  | "archived";

export type EmploymentType =
  | "full_time"
  | "part_time"
  | "contract"
  | "intern";

export type WorkArrangement = "onsite" | "hybrid" | "remote";

export type TaskStatus = "todo" | "in_progress" | "completed" | "blocked";

export type TaskPriority = "low" | "medium" | "high" | "urgent";

export type LeaveRequestStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled";

export type AutomationExecutionStatus = "success" | "failed" | "skipped";

export interface SessionContext {
  userId: string;
  orgId: string;
  role: OrgRole;
  employeeId: string | null;
  isDemo: boolean;
  orgName: string;
  userName?: string | null;
  userEmail?: string | null;
}

export interface DuplicateMatch {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string | null;
  employmentStatus: EmploymentStatus;
  blocking: boolean;
  isArchived: boolean;
  matchedFields: string[];
  similarityScore: number;
}
