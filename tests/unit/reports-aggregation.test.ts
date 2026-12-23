import { describe, expect, it } from "vitest";
import {
  buildReportsCsv,
  computeDocumentCompliance,
  computeOnboardingBottlenecks,
  computeOnboardingDuration,
  computeTaskCompletion,
  parseReportFilters,
  type ReportsData,
} from "@/services/reports.service";

describe("reports aggregation helpers", () => {
  describe("parseReportFilters", () => {
    const anchor = new Date("2026-06-15T12:00:00.000Z");

    it("applies default 90d preset and all filters when params are omitted", () => {
      const filters = parseReportFilters({}, anchor);
      expect(filters.preset).toBe("90d");
      expect(filters.to).toBe("2026-06-15");
      expect(filters.from).toBe("2026-03-17");
      expect(filters.departmentId).toBe("all");
      expect(filters.status).toBe("all");
    });

    it("supports 30d, 6m, 12m, and custom date ranges (swapping inverted bounds)", () => {
      expect(parseReportFilters({ preset: "30d" }, anchor).from).toBe(
        "2026-05-16",
      );
      expect(parseReportFilters({ preset: "6m" }, anchor).from).toBe(
        "2025-12-15",
      );
      expect(parseReportFilters({ preset: "12m" }, anchor).from).toBe(
        "2025-06-15",
      );

      const inverted = parseReportFilters(
        {
          preset: "custom",
          from: "2026-06-10",
          to: "2026-05-01",
          departmentId: "dept-1",
          status: "onboarding",
        },
        anchor,
      );
      expect(inverted.from).toBe("2026-05-01");
      expect(inverted.to).toBe("2026-06-10");
      expect(inverted.departmentId).toBe("dept-1");
      expect(inverted.status).toBe("onboarding");
    });

    it("falls back safely on invalid status or preset values", () => {
      const filters = parseReportFilters(
        { preset: "bogus", status: "not_a_status" },
        anchor,
      );
      expect(filters.preset).toBe("90d");
      expect(filters.status).toBe("all");
    });
  });

  describe("computeOnboardingDuration", () => {
    const now = new Date("2026-06-15T12:00:00.000Z");

    it("returns zeroes and null extrema when there are no records", () => {
      expect(computeOnboardingDuration([], now)).toEqual({
        overallAvgDays: 0,
        completedAvgDays: 0,
        inProgressAvgDays: 0,
        completedCount: 0,
        inProgressCount: 0,
        medianDays: 0,
        fastestDays: null,
        slowestDays: null,
      });
    });

    it("computes average, median, fastest, and slowest durations across completed and active records", () => {
      const result = computeOnboardingDuration(
        [
          {
            start_date: "2026-05-01",
            completed_at: "2026-05-11T10:00:00.000Z", // 10 days
            current_stage: "completed",
          },
          {
            start_date: "2026-05-01",
            completed_at: "2026-05-21T10:00:00.000Z", // 20 days
            current_stage: "completed",
          },
          {
            start_date: "2026-06-05",
            completed_at: null, // 10 days in progress
            current_stage: "documents_under_review",
          },
          {
            start_date: "2026-06-20", // future start clamps to 0
            completed_at: null,
            current_stage: "application_received",
          },
        ],
        now,
      );

      expect(result.completedCount).toBe(2);
      expect(result.inProgressCount).toBe(2);
      expect(result.completedAvgDays).toBe(15);
      expect(result.inProgressAvgDays).toBe(5);
      expect(result.overallAvgDays).toBe(10);
      expect(result.medianDays).toBe(10);
      expect(result.fastestDays).toBe(0);
      expect(result.slowestDays).toBe(20);
    });
  });

  describe("computeOnboardingBottlenecks", () => {
    const now = new Date("2026-06-15T12:00:00.000Z");

    it("aggregates active stages, computes avg days stuck, counts overdue, and excludes completed", () => {
      const result = computeOnboardingBottlenecks(
        [
          {
            current_stage: "documents_pending",
            start_date: "2026-06-01",
            due_date: "2026-06-10", // overdue
            last_status_update: "2026-06-05T12:00:00.000Z", // 10 days stuck
          },
          {
            current_stage: "documents_pending",
            start_date: "2026-06-08",
            due_date: "2026-06-25", // not overdue
            last_status_update: "2026-06-11T12:00:00.000Z", // 4 days stuck
          },
          {
            current_stage: "completed",
            start_date: "2026-05-01",
            due_date: "2026-05-15",
            last_status_update: "2026-05-10T12:00:00.000Z",
          },
        ],
        now,
      );

      expect(result).toHaveLength(7);
      expect(result.find((s) => s.stage === "completed")).toBeUndefined();

      const pending = result.find((s) => s.stage === "documents_pending");
      expect(pending).toEqual({
        stage: "documents_pending",
        label: "Documents Pending",
        count: 2,
        avgDaysStuck: 7,
        overdueCount: 1,
      });

      const emptyStage = result.find((s) => s.stage === "account_setup");
      expect(emptyStage?.count).toBe(0);
      expect(emptyStage?.avgDaysStuck).toBe(0);
      expect(emptyStage?.overdueCount).toBe(0);
    });
  });

  describe("computeDocumentCompliance", () => {
    it("counts approved and expiring_soon as compliant and all others as non-compliant", () => {
      const result = computeDocumentCompliance([
        { status: "approved" },
        { status: "approved" },
        { status: "expiring_soon" },
        { status: "pending_review" },
        { status: "uploaded" },
        { status: "missing" },
        { status: "rejected" },
        { status: "expired" },
      ]);

      expect(result.totalDocuments).toBe(8);
      expect(result.compliantCount).toBe(3);
      expect(result.nonCompliantCount).toBe(5);
      expect(result.complianceRate).toBe(37.5);

      // uploaded is normalized into pending_review bucket
      const pendingBucket = result.breakdown.find(
        (b) => b.status === "pending_review",
      );
      expect(pendingBucket?.count).toBe(2);
      expect(pendingBucket?.isCompliant).toBe(false);
    });

    it("returns 0% safely when there are no documents", () => {
      const result = computeDocumentCompliance([]);
      expect(result.totalDocuments).toBe(0);
      expect(result.complianceRate).toBe(0);
    });
  });

  describe("computeTaskCompletion", () => {
    const now = new Date("2026-06-15T12:00:00.000Z");

    it("calculates completion %, overdue tasks (excluding completed), and priority breakdown", () => {
      const result = computeTaskCompletion(
        [
          { status: "completed", priority: "urgent", due_date: "2026-06-01" },
          { status: "in_progress", priority: "urgent", due_date: "2026-06-10" }, // overdue
          { status: "todo", priority: "high", due_date: "2026-06-20" }, // future
          { status: "blocked", priority: "low", due_date: "2026-06-05" }, // overdue
        ],
        now,
      );

      expect(result.total).toBe(4);
      expect(result.completed).toBe(1);
      expect(result.overdue).toBe(2);
      expect(result.completionRate).toBe(25);

      const urgent = result.byPriority.find((p) => p.priority === "urgent");
      expect(urgent).toEqual({
        priority: "urgent",
        label: "Urgent",
        total: 2,
        completed: 1,
        overdue: 1,
        completionRate: 50,
      });
    });
  });

  describe("buildReportsCsv", () => {
    it("sanitizes formula-injection cells and includes all report sections", () => {
      const sample: ReportsData = {
        filters: {
          preset: "90d",
          from: "2026-03-17",
          to: "2026-06-15",
          departmentId: "all",
          status: "all",
        },
        generatedAt: "2026-06-15T12:00:00.000Z",
        departments: [{ id: "d1", name: "Engineering" }],
        headcount: {
          total: 10,
          activeWorkforce: 9,
          byStatus: [
            { status: "active", label: "Active", count: 8, percentage: 80 },
          ],
        },
        departmentDistribution: [
          {
            departmentId: "d1",
            department: "=CMD|' /C calc'!A0",
            count: 6,
            activeCount: 5,
            onboardingCount: 1,
            percentage: 60,
          },
        ],
        monthlyHiringTrends: [
          { monthKey: "2026-06", label: "Jun 26", hires: 2, cumulative: 10 },
        ],
        onboardingDuration: {
          overallAvgDays: 12.5,
          completedAvgDays: 14,
          inProgressAvgDays: 11,
          completedCount: 3,
          inProgressCount: 2,
          medianDays: 12,
          fastestDays: 7,
          slowestDays: 21,
        },
        onboardingBottlenecks: [
          {
            stage: "documents_pending",
            label: "Documents Pending",
            count: 2,
            avgDaysStuck: 6.5,
            overdueCount: 1,
          },
        ],
        documentCompliance: {
          totalDocuments: 20,
          compliantCount: 16,
          nonCompliantCount: 4,
          complianceRate: 80,
          breakdown: [
            {
              status: "approved",
              label: "Approved",
              count: 16,
              isCompliant: true,
            },
          ],
        },
        pendingVerification: [
          {
            id: "doc-1",
            title: "+SUM(A1:A5)",
            documentType: "Passport",
            employeeId: "emp-1",
            employeeName: "@malicious, Name",
            employeeCode: "HF-001",
            department: "Engineering",
            status: "pending_review",
            uploadedAt: "2026-06-10T00:00:00.000Z",
            ageDays: 5,
          },
        ],
        leaveUtilization: {
          summary: {
            totalAllocated: 100,
            totalUsed: 25,
            totalPending: 5,
            utilizationRate: 25,
          },
          byLeaveType: [
            {
              leaveTypeId: "lt-1",
              leaveTypeName: "Annual Leave",
              isPaid: true,
              allocatedDays: 100,
              usedDays: 25,
              pendingDays: 5,
              remainingDays: 75,
              utilizationRate: 25,
            },
          ],
          byDepartment: [
            {
              department: "Engineering",
              allocatedDays: 100,
              usedDays: 25,
              pendingDays: 5,
              utilizationRate: 25,
            },
          ],
        },
        taskCompletion: {
          total: 10,
          completed: 7,
          inProgress: 2,
          todo: 1,
          blocked: 0,
          overdue: 1,
          completionRate: 70,
          byPriority: [
            {
              priority: "high",
              label: "High",
              total: 5,
              completed: 4,
              overdue: 1,
              completionRate: 80,
            },
          ],
        },
      };

      const csv = buildReportsCsv(sample, "=HYPERLINK(\"http://evil\")");
      const lines = csv.split("\r\n");

      expect(lines[0]).toBe("Section,Category,Metric,Value,Secondary,Notes");
      expect(csv).toContain("\"'=HYPERLINK(\"\"http://evil\"\")\"");
      expect(csv).toContain("'=CMD|' /C calc'!A0");
      expect(csv).toContain("'+SUM(A1:A5)");
      expect(csv).toContain("\"'@malicious, Name\"");
      expect(csv).toContain("Onboarding Duration,Overall,Average Days,12.5");
      expect(csv).toContain("Document Compliance,Summary,Compliance Rate,80%");
      expect(csv).toContain("Leave Utilization,Summary,Utilization Rate,25%");
      expect(csv).toContain("Task Completion,Summary,Completion Rate,70%");
    });
  });
});
