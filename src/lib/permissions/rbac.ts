import type { OrgRole } from "@/types/domain";

export type RbacAction =
  | "view_employee"
  | "create_employee"
  | "edit_employee"
  | "edit_employee_contact"
  | "archive_employee"
  | "restore_employee"
  | "upload_document"
  | "approve_document"
  | "reject_document"
  | "manage_document_requirements"
  | "transition_onboarding"
  | "reopen_onboarding"
  | "view_operational_activity"
  | "view_all_activity"
  | "manage_taxonomy"
  | "manage_organization"
  | "reset_demo"
  | "switch_demo_role";

export interface RbacContext {
  isSelf?: boolean;
  isDemo?: boolean;
}

export function canAccessRoute(role: OrgRole, pathname: string): boolean {
  const normalized = pathname.split("?")[0].replace(/\/+$/, "") || "/";

  if (role === "admin") {
    return true;
  }

  if (role === "hr_manager") {
    if (normalized === "/settings/organization" || normalized.startsWith("/settings/organization/")) {
      return false;
    }
    return true;
  }

  // role === "employee"
  if (
    normalized === "/activity" ||
    normalized.startsWith("/activity/") ||
    normalized === "/reports" ||
    normalized.startsWith("/reports/") ||
    normalized === "/settings/automations" ||
    normalized.startsWith("/settings/automations/")
  ) {
    return false;
  }

  if (
    normalized === "/settings/organization" ||
    normalized.startsWith("/settings/organization/") ||
    normalized === "/settings/departments" ||
    normalized.startsWith("/settings/departments/") ||
    normalized === "/settings/positions" ||
    normalized.startsWith("/settings/positions/") ||
    normalized === "/settings/document-requirements" ||
    normalized.startsWith("/settings/document-requirements/")
  ) {
    return false;
  }

  return true;
}

export function canPerformAction(
  role: OrgRole,
  action: RbacAction,
  context: RbacContext = {}
): boolean {
  if (action === "switch_demo_role") {
    return context.isDemo === true;
  }

  if (action === "reset_demo") {
    return context.isDemo === true && (role === "admin" || role === "hr_manager");
  }

  if (role === "admin") {
    return true;
  }

  if (role === "hr_manager") {
    switch (action) {
      case "manage_organization":
      case "view_all_activity":
        return false;
      default:
        return true;
    }
  }

  // role === "employee"
  switch (action) {
    case "view_employee":
    case "edit_employee_contact":
    case "upload_document":
      return context.isSelf === true;
    default:
      return false;
  }
}
