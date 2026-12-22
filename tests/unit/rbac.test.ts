import { describe, expect, it } from "vitest";
import { canAccessRoute, canPerformAction } from "@/lib/permissions/rbac";

describe("RBAC route access", () => {
  it("grants admin access to all Milestone 1 routes", () => {
    const routes = [
      "/dashboard",
      "/employees",
      "/employees/emp-1",
      "/onboarding",
      "/documents",
      "/activity",
      "/settings",
      "/settings/organization",
      "/help",
    ];
    for (const route of routes) {
      expect(canAccessRoute("admin", route)).toBe(true);
    }
  });

  it("grants hr_manager access to operational routes and limited settings", () => {
    expect(canAccessRoute("hr_manager", "/dashboard")).toBe(true);
    expect(canAccessRoute("hr_manager", "/employees")).toBe(true);
    expect(canAccessRoute("hr_manager", "/onboarding")).toBe(true);
    expect(canAccessRoute("hr_manager", "/documents")).toBe(true);
    expect(canAccessRoute("hr_manager", "/activity")).toBe(true);
    expect(canAccessRoute("hr_manager", "/settings")).toBe(true);
    expect(canAccessRoute("hr_manager", "/help")).toBe(true);
    expect(canAccessRoute("hr_manager", "/settings/organization")).toBe(false);
  });

  it("restricts employee role from /activity and admin settings routes", () => {
    expect(canAccessRoute("employee", "/dashboard")).toBe(true);
    expect(canAccessRoute("employee", "/employees")).toBe(true);
    expect(canAccessRoute("employee", "/onboarding")).toBe(true);
    expect(canAccessRoute("employee", "/documents")).toBe(true);
    expect(canAccessRoute("employee", "/settings")).toBe(true);
    expect(canAccessRoute("employee", "/help")).toBe(true);
    expect(canAccessRoute("employee", "/activity")).toBe(false);
    expect(canAccessRoute("employee", "/activity/123")).toBe(false);
    expect(canAccessRoute("employee", "/settings/organization")).toBe(false);
    expect(canAccessRoute("employee", "/settings/departments")).toBe(false);
  });
});

describe("RBAC action permissions", () => {
  it("allows admin all workspace actions and demo switching only in demo orgs", () => {
    expect(canPerformAction("admin", "create_employee")).toBe(true);
    expect(canPerformAction("admin", "archive_employee")).toBe(true);
    expect(canPerformAction("admin", "approve_document")).toBe(true);
    expect(canPerformAction("admin", "transition_onboarding")).toBe(true);
    expect(canPerformAction("admin", "reopen_onboarding")).toBe(true);
    expect(canPerformAction("admin", "view_all_activity")).toBe(true);
    expect(canPerformAction("admin", "manage_organization")).toBe(true);
    expect(canPerformAction("admin", "manage_taxonomy")).toBe(true);

    expect(canPerformAction("admin", "switch_demo_role", { isDemo: true })).toBe(true);
    expect(canPerformAction("admin", "switch_demo_role", { isDemo: false })).toBe(false);
    expect(canPerformAction("admin", "switch_demo_role")).toBe(false);
  });

  it("grants hr_manager HR operations and taxonomy but denies org profile & system activity", () => {
    expect(canPerformAction("hr_manager", "create_employee")).toBe(true);
    expect(canPerformAction("hr_manager", "edit_employee")).toBe(true);
    expect(canPerformAction("hr_manager", "archive_employee")).toBe(true);
    expect(canPerformAction("hr_manager", "approve_document")).toBe(true);
    expect(canPerformAction("hr_manager", "reject_document")).toBe(true);
    expect(canPerformAction("hr_manager", "transition_onboarding")).toBe(true);
    expect(canPerformAction("hr_manager", "reopen_onboarding")).toBe(true);
    expect(canPerformAction("hr_manager", "manage_taxonomy")).toBe(true);
    expect(canPerformAction("hr_manager", "view_operational_activity")).toBe(true);

    expect(canPerformAction("hr_manager", "manage_organization")).toBe(false);
    expect(canPerformAction("hr_manager", "view_all_activity")).toBe(false);
    expect(canPerformAction("hr_manager", "switch_demo_role", { isDemo: true })).toBe(true);
    expect(canPerformAction("hr_manager", "switch_demo_role", { isDemo: false })).toBe(false);
  });

  it("scopes employee role strictly to self-service actions", () => {
    expect(canPerformAction("employee", "view_employee", { isSelf: true })).toBe(true);
    expect(canPerformAction("employee", "view_employee", { isSelf: false })).toBe(false);
    expect(canPerformAction("employee", "edit_employee_contact", { isSelf: true })).toBe(true);
    expect(canPerformAction("employee", "edit_employee_contact", { isSelf: false })).toBe(false);
    expect(canPerformAction("employee", "upload_document", { isSelf: true })).toBe(true);
    expect(canPerformAction("employee", "upload_document", { isSelf: false })).toBe(false);

    expect(canPerformAction("employee", "create_employee")).toBe(false);
    expect(canPerformAction("employee", "edit_employee")).toBe(false);
    expect(canPerformAction("employee", "archive_employee")).toBe(false);
    expect(canPerformAction("employee", "approve_document")).toBe(false);
    expect(canPerformAction("employee", "reject_document")).toBe(false);
    expect(canPerformAction("employee", "transition_onboarding")).toBe(false);
    expect(canPerformAction("employee", "reopen_onboarding")).toBe(false);
    expect(canPerformAction("employee", "view_operational_activity")).toBe(false);
    expect(canPerformAction("employee", "manage_taxonomy")).toBe(false);
    expect(canPerformAction("employee", "manage_organization")).toBe(false);

    expect(canPerformAction("employee", "switch_demo_role", { isDemo: true })).toBe(true);
    expect(canPerformAction("employee", "switch_demo_role", { isDemo: false })).toBe(false);
  });
});
