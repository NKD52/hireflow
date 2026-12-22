import { describe, expect, it } from "vitest";
import {
  buildDashboardReportCsv,
  computePeriodDelta,
  getRangeWindow,
  parseDashboardRange,
  type DashboardData,
} from "@/services/dashboard.service";

describe("dashboard metrics helpers", () => {
  describe("parseDashboardRange", () => {
    it("accepts valid ranges and falls back to 30d for unknown values", () => {
      expect(parseDashboardRange("7d")).toBe("7d");
      expect(parseDashboardRange("30d")).toBe("30d");
      expect(parseDashboardRange("90d")).toBe("90d");
      expect(parseDashboardRange("12m")).toBe("12m");
      expect(parseDashboardRange("invalid")).toBe("30d");
      expect(parseDashboardRange(null)).toBe("30d");
      expect(parseDashboardRange(undefined)).toBe("30d");
    });
  });

  describe("computePeriodDelta", () => {
    it("computes positive and negative percentage changes rounded to 1 decimal", () => {
      expect(computePeriodDelta(120, 100)).toBe(20);
      expect(computePeriodDelta(75, 100)).toBe(-25);
      expect(computePeriodDelta(10, 3)).toBe(233.3);
      expect(computePeriodDelta(7, 8)).toBe(-12.5);
    });

    it("handles zero baseline without NaN or Infinity", () => {
      expect(computePeriodDelta(0, 0)).toBe(0);
      expect(computePeriodDelta(5, 0)).toBeNull();
      expect(computePeriodDelta(0, 10)).toBe(-100);
    });
  });

  describe("getRangeWindow", () => {
    it("computes exact current and previous boundaries for each range", () => {
      const anchor = new Date("2026-06-15T12:00:00.000Z");

      const w7 = getRangeWindow("7d", anchor);
      expect(w7.currentStart.toISOString()).toBe("2026-06-08T12:00:00.000Z");
      expect(w7.previousStart.toISOString()).toBe("2026-06-01T12:00:00.000Z");
      expect(w7.buckets).toHaveLength(7);

      const w30 = getRangeWindow("30d", anchor);
      expect(w30.currentStart.toISOString()).toBe("2026-05-16T12:00:00.000Z");
      expect(w30.previousStart.toISOString()).toBe("2026-04-16T12:00:00.000Z");
      expect(w30.buckets.length).toBeGreaterThanOrEqual(6);

      const w90 = getRangeWindow("90d", anchor);
      expect(w90.currentStart.toISOString()).toBe("2026-03-17T12:00:00.000Z");
      expect(w90.previousStart.toISOString()).toBe("2025-12-17T12:00:00.000Z");
      expect(w90.buckets.length).toBeGreaterThanOrEqual(6);

      const w12m = getRangeWindow("12m", anchor);
      expect(w12m.currentStart.toISOString()).toBe("2025-06-15T12:00:00.000Z");
      expect(w12m.previousStart.toISOString()).toBe("2024-06-15T12:00:00.000Z");
      expect(w12m.buckets).toHaveLength(12);
    });
  });

  describe("buildDashboardReportCsv", () => {
    it("builds a formula-injection-safe CSV summary", () => {
      const sample: DashboardData = {
        range: "30d",
        generatedAt: "2026-06-15T12:00:00.000Z",
        kpis: {
          totalEmployees: {
            value: 42,
            previousValue: 38,
            deltaPercent: 10.5,
            sparkline: [38, 39, 40, 41, 42],
          },
          activeOnboarding: {
            value: 6,
            previousValue: 4,
            deltaPercent: 50,
            sparkline: [4, 5, 5, 6, 6],
          },
          pendingDocumentReviews: {
            value: 3,
            previousValue: 0,
            deltaPercent: null,
            sparkline: [0, 1, 2, 2, 3],
          },
          employeesOnLeave: {
            value: 2,
            previousValue: 2,
            deltaPercent: 0,
            sparkline: [2, 2, 2, 2, 2],
          },
        },
        growthSeries: [{ label: "Jun 1", count: 42 }],
        departmentDistribution: [
          { department: "=CMD|' /C calc'!A0", count: 14 },
          { department: "Engineering", count: 28 },
        ],
        onboardingFunnel: [
          { stage: "application_received", label: "Application Received", count: 2 },
        ],
        leaveTrends: [{ label: "Jun 1", requests: 2, days: 5 }],
        documentBreakdown: [{ status: "approved", label: "Approved", count: 20 }],
        recentAdditions: [],
        pendingActions: [],
        upcomingJoins: [],
        expiringDocuments: [],
        recentActivity: [],
        onboardingProgress: [],
      };

      const csv = buildDashboardReportCsv(sample, "=HYPERLINK(\"http://evil\")");
      const lines = csv.split("\r\n");

      expect(lines[0]).toBe("Section,Metric,Current,Previous,Delta %,Notes");
      // Formula injection cells must be escaped with leading apostrophe
      expect(csv).toContain("'=CMD|' /C calc'!A0");
      expect(csv).toContain("'=HYPERLINK(\"\"http://evil\"\")");
      expect(csv).toContain("KPI,Total employees,42,38,10.5%");
      expect(csv).toContain("KPI,Pending document reviews,3,0,N/A");
    });
  });
});
