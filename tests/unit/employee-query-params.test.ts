import { describe, expect, it } from "vitest";
import {
  bulkEmployeeActionSchema,
  checkDuplicatesSchema,
  createEmployeeSchema,
  employeeDraftSchema,
  employeeSelfUpdateSchema,
  parseEmployeeListParams,
  updateEmployeeSchema,
} from "@/lib/validations/employee";

describe("parseEmployeeListParams", () => {
  it("returns safe defaults when given empty search params", () => {
    const parsed = parseEmployeeListParams(new URLSearchParams());
    expect(parsed).toEqual({
      page: 1,
      pageSize: 20,
      search: "",
      departmentId: undefined,
      status: undefined,
      employmentType: undefined,
      showArchived: false,
      sortBy: "created_at",
      sortDir: "desc",
    });
  });

  it("clamps malformed pagination and ignores SQL-injection sort fields", () => {
    const params = new URLSearchParams(
      "page=-5&pageSize=9999&sort=drop_table&sortBy=drop_table;DELETE&sortDir=sideways&status=invalid_status&employmentType=ceo",
    );
    const parsed = parseEmployeeListParams(params);
    expect(parsed.page).toBe(1);
    expect(parsed.pageSize).toBe(50);
    expect(parsed.sortBy).toBe("created_at");
    expect(parsed.sortDir).toBe("desc");
    expect(parsed.status).toBeUndefined();
    expect(parsed.employmentType).toBeUndefined();
  });

  it("clamps non-numeric or zero page/pageSize safely", () => {
    const params = new URLSearchParams("page=abc&pageSize=0");
    const parsed = parseEmployeeListParams(params);
    expect(parsed.page).toBe(1);
    expect(parsed.pageSize).toBe(20);
  });

  it("accepts allowlisted sort columns and valid filters", () => {
    const deptUuid = "11111111-1111-4111-8111-111111111111";
    const params = new URLSearchParams({
      page: "3",
      pageSize: "10",
      search: "  Amina Tariq  ",
      departmentId: deptUuid,
      status: "onboarding",
      employmentType: "full_time",
      showArchived: "true",
      sortBy: "joining_date",
      sortDir: "asc",
    });

    const parsed = parseEmployeeListParams(params);
    expect(parsed).toEqual({
      page: 3,
      pageSize: 10,
      search: "Amina Tariq",
      departmentId: deptUuid,
      status: "onboarding",
      employmentType: "full_time",
      showArchived: true,
      sortBy: "joining_date",
      sortDir: "asc",
    });
  });

  it("drops invalid departmentId that is not a UUID", () => {
    const params = new URLSearchParams("departmentId=not-a-uuid");
    const parsed = parseEmployeeListParams(params);
    expect(parsed.departmentId).toBeUndefined();
  });
});

describe("employee duplicate override & schemas", () => {
  it("requires justification when overrideDuplicate is true on create", () => {
    const missing = createEmployeeSchema.safeParse({
      firstName: "Bilal",
      lastName: "Mahmood",
      email: "bilal.new@northstar-demo.io",
      overrideDuplicate: true,
      duplicateJustification: "   ",
    });
    expect(missing.success).toBe(false);

    const valid = createEmployeeSchema.safeParse({
      firstName: "Bilal",
      lastName: "Mahmood",
      email: "bilal.new@northstar-demo.io",
      overrideDuplicate: true,
      duplicateJustification: "Confirmed different individual with similar name in Karachi office.",
    });
    expect(valid.success).toBe(true);
  });

  it("requires justification when overrideDuplicate is true on update", () => {
    const missing = updateEmployeeSchema.safeParse({
      firstName: "Bilal",
      overrideDuplicate: true,
      duplicateJustification: "no",
    });
    expect(missing.success).toBe(false);

    const valid = updateEmployeeSchema.safeParse({
      firstName: "Bilal",
      overrideDuplicate: true,
      duplicateJustification: "Verified HR confirmation for phone number update.",
    });
    expect(valid.success).toBe(true);
  });

  it("validates checkDuplicatesSchema", () => {
    const result = checkDuplicatesSchema.safeParse({
      email: "  Test@Example.com ",
      phone: "+92-300-5550101",
      employeeCode: "NS-1001",
      fullName: "Bilal Mahmood",
    });
    expect(result.success).toBe(true);
  });

  it("restricts employeeSelfUpdateSchema to permitted contact fields", () => {
    const parsed = employeeSelfUpdateSchema.parse({
      phone: "+92-300-1112233",
      city: "Lahore",
      country: "Pakistan",
      officeLocation: "Lahore HQ",
    });
    expect(parsed.phone).toBe("+92-300-1112233");
    expect(parsed.city).toBe("Lahore");
  });

  it("validates bulkEmployeeActionSchema and employeeDraftSchema", () => {
    expect(
      bulkEmployeeActionSchema.safeParse({
        action: "archive",
        employeeIds: ["11111111-1111-4111-8111-111111111111"],
      }).success,
    ).toBe(true);

    expect(
      bulkEmployeeActionSchema.safeParse({
        action: "archive",
        employeeIds: [],
      }).success,
    ).toBe(false);

    expect(
      employeeDraftSchema.safeParse({
        step: 2,
        payload: { firstName: "Sana" },
      }).success,
    ).toBe(true);

    expect(
      employeeDraftSchema.safeParse({
        step: 9,
        payload: {},
      }).success,
    ).toBe(false);
  });
});
