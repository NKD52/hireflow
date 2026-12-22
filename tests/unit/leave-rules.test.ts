import { describe, expect, it } from "vitest";
import {
  calculateWorkingDays,
  hasOverlappingLeave,
  validateLeaveBalance,
} from "@/lib/domain/leave-rules";

describe("calculateWorkingDays", () => {
  it("counts weekdays in a standard Mon-Fri week", () => {
    // 2026-12-21 is Monday, 2026-12-25 is Friday
    expect(calculateWorkingDays("2026-12-21", "2026-12-25", [])).toBe(5);
  });

  it("handles single-day weekday and single-day weekend requests", () => {
    // 2026-12-22 is Tuesday, 2026-12-26 is Saturday
    expect(calculateWorkingDays("2026-12-22", "2026-12-22", [])).toBe(1);
    expect(calculateWorkingDays("2026-12-26", "2026-12-26", [])).toBe(0);
  });

  it("excludes Saturday and Sunday across a multi-week span", () => {
    // Fri 2026-12-18 to Tue 2026-12-22 -> Fri, Mon, Tue = 3
    expect(calculateWorkingDays("2026-12-18", "2026-12-22", [])).toBe(3);
  });

  it("excludes organization holidays falling on working days", () => {
    // Mon 2026-12-21 to Fri 2026-12-25 with Thu & Fri holidays = 3
    expect(
      calculateWorkingDays("2026-12-21", "2026-12-25", [
        "2026-12-24",
        "2026-12-25",
        "2026-12-26", // weekend holiday should not double-subtract
        "2026-01-01", // outside range
      ])
    ).toBe(3);
  });

  it("supports custom organization working days (e.g. Sun-Thu)", () => {
    // Sun 2026-12-20 to Sat 2026-12-26 with workingDays = [0, 1, 2, 3, 4] (Sun-Thu) -> 5
    expect(
      calculateWorkingDays("2026-12-20", "2026-12-26", [], [0, 1, 2, 3, 4])
    ).toBe(5);
    // Fri 2026-12-25 and Sat 2026-12-26 are weekend in Sun-Thu schedule -> 0
    expect(
      calculateWorkingDays("2026-12-25", "2026-12-26", [], [0, 1, 2, 3, 4])
    ).toBe(0);
  });

  it("accepts Date instances as well as YYYY-MM-DD strings", () => {
    expect(
      calculateWorkingDays(
        new Date("2026-12-21T00:00:00Z"),
        new Date("2026-12-23T00:00:00Z"),
        []
      )
    ).toBe(3);
  });

  it("returns 0 when endDate is before startDate or dates are invalid", () => {
    expect(calculateWorkingDays("2026-12-25", "2026-12-21", [])).toBe(0);
    expect(calculateWorkingDays("invalid-date", "2026-12-21", [])).toBe(0);
    expect(calculateWorkingDays("2026-12-21", "invalid-date", [])).toBe(0);
  });
});

describe("hasOverlappingLeave", () => {
  const existing = [
    { id: "req-approved", startDate: "2026-12-10", endDate: "2026-12-14", status: "approved" },
    { id: "req-pending", startDate: "2026-12-21", endDate: "2026-12-23", status: "pending" },
    { id: "req-rejected", startDate: "2026-12-01", endDate: "2026-12-05", status: "rejected" },
    { id: "req-cancelled", startDate: "2026-12-28", endDate: "2026-12-30", status: "cancelled" },
  ];

  it("returns no overlap for non-overlapping date ranges", () => {
    expect(hasOverlappingLeave("2026-12-15", "2026-12-18", existing)).toEqual({
      overlaps: false,
      conflictingIds: [],
    });
  });

  it("ignores rejected and cancelled leave requests", () => {
    expect(hasOverlappingLeave("2026-12-02", "2026-12-04", existing)).toEqual({
      overlaps: false,
      conflictingIds: [],
    });
    expect(hasOverlappingLeave("2026-12-28", "2026-12-30", existing)).toEqual({
      overlaps: false,
      conflictingIds: [],
    });
  });

  it("detects overlapping approved and pending requests including boundary dates", () => {
    expect(hasOverlappingLeave("2026-12-14", "2026-12-16", existing)).toEqual({
      overlaps: true,
      conflictingIds: ["req-approved"],
    });
    expect(hasOverlappingLeave("2026-12-12", "2026-12-22", existing)).toEqual({
      overlaps: true,
      conflictingIds: ["req-approved", "req-pending"],
    });
  });

  it("excludes the specified request id when editing an existing request", () => {
    expect(
      hasOverlappingLeave("2026-12-21", "2026-12-23", existing, "req-pending")
    ).toEqual({
      overlaps: false,
      conflictingIds: [],
    });
  });
});

describe("validateLeaveBalance", () => {
  it("allows paid leave when workingDays is within or equal to remainingDays", () => {
    expect(validateLeaveBalance(3, 5, true)).toEqual({ ok: true });
    expect(validateLeaveBalance(5, 5, true)).toEqual({ ok: true });
  });

  it("rejects paid leave when workingDays exceeds remainingDays", () => {
    const result = validateLeaveBalance(6, 5, true);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("5");
      expect(result.error).toContain("6");
    }
  });

  it("allows unpaid leave regardless of remaining balance", () => {
    expect(validateLeaveBalance(10, 0, false)).toEqual({ ok: true });
    expect(validateLeaveBalance(5, 2, false)).toEqual({ ok: true });
  });

  it("rejects requests with zero or negative working days", () => {
    const zeroResult = validateLeaveBalance(0, 10, true);
    expect(zeroResult.ok).toBe(false);
    const negResult = validateLeaveBalance(-2, 10, false);
    expect(negResult.ok).toBe(false);
  });
});
