import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/permissions/guards";
import {
  createEmployeeSchema,
  parseEmployeeListParams,
} from "@/lib/validations/employee";
import type { Database } from "@/types/database";
import type { SessionContext } from "@/types/domain";

vi.mock("server-only", () => ({}));

function loadEnvLocalIfPresent(): void {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;

  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key] && value) {
      process.env[key] = value;
    }
  }
}

loadEnvLocalIfPresent();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const hasSupabaseEnv = Boolean(
  SUPABASE_URL && SUPABASE_ANON_KEY && SUPABASE_SERVICE_ROLE_KEY,
);

function createAuthedClient(accessToken: string): SupabaseClient<Database> {
  return createClient<Database>(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

describe.skipIf(!hasSupabaseEnv)(
  "Employee duplicate prevention, concurrent race safety, query clamping & CSV escaping (Review Focus #1 & #5)",
  () => {
    let admin: SupabaseClient<Database>;
    let authedClient: SupabaseClient<Database>;
    let userId = "";
    let orgId = "";
    let ctx: SessionContext;

    beforeAll(async () => {
      const { createDemoWorkspace } = await import("@/services/demo.service");

      admin = createClient<Database>(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      });

      const runId = crypto.randomUUID().slice(0, 8);
      const email = `emp-dup-${runId}@northstar-test.local`;
      const password = `TestPass!${runId}99`;

      const { data: created, error: createErr } =
        await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { full_name: "HR Test Admin" },
        });
      if (createErr || !created.user) {
        throw new Error(`Failed to create test user: ${createErr?.message}`);
      }
      userId = created.user.id;

      const anon = createClient<Database>(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data: signInData, error: signInErr } =
        await anon.auth.signInWithPassword({ email, password });
      if (signInErr || !signInData.session) {
        throw new Error(`Failed to sign in test user: ${signInErr?.message}`);
      }

      authedClient = createAuthedClient(signInData.session.access_token);

      const ws = await createDemoWorkspace(userId);
      orgId = ws.orgId;

      ctx = {
        userId,
        orgId,
        role: "admin",
        employeeId: null,
        isDemo: true,
        orgName: "Northstar Industries",
        userName: "HR Test Admin",
        userEmail: email,
      };
    }, 60_000);

    afterAll(async () => {
      if (!admin) return;
      if (orgId) {
        await admin.from("organizations").delete().eq("id", orgId);
      }
      if (userId) {
        await admin.auth.admin.deleteUser(userId);
      }
    }, 30_000);

    it("handles concurrent duplicate email creation safely (1 succeeds, 1 returns structured 409)", async () => {
      const { createEmployee } = await import("@/services/employee.service");

      const basePayload = {
        firstName: "Zara",
        lastName: "Concurrency",
        phone: "+92-300-9911001",
        city: "Lahore",
        country: "Pakistan",
        officeLocation: "Lahore HQ",
        employmentType: "full_time" as const,
        workArrangement: "hybrid" as const,
        employmentStatus: "onboarding" as const,
        startOnboarding: false,
        overrideDuplicate: false,
      };

      const [res1, res2] = await Promise.allSettled([
        createEmployee(
          ctx,
          createEmployeeSchema.parse({
            ...basePayload,
            email: "  Race.Condition@Northstar-Demo.io ",
            employeeCode: "NS-9101",
          }),
          authedClient,
        ),
        createEmployee(
          ctx,
          createEmployeeSchema.parse({
            ...basePayload,
            email: "race.condition@northstar-demo.io",
            employeeCode: "NS-9102",
          }),
          authedClient,
        ),
      ]);

      const fulfilled = [res1, res2].filter((r) => r.status === "fulfilled");
      const rejected = [res1, res2].filter(
        (r): r is PromiseRejectedResult => r.status === "rejected",
      );

      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect(rejected[0].reason).toBeInstanceOf(ApiError);
      expect(rejected[0].reason).toMatchObject({
        status: 409,
        code: "DUPLICATE_EMPLOYEE",
      });
    }, 30_000);

    it("flags archived employee match as non-blocking warning and supports restore", async () => {
      const {
        archiveEmployee,
        checkEmployeeDuplicates,
        createEmployee,
        restoreEmployee,
      } = await import("@/services/employee.service");

      const created = await createEmployee(
        ctx,
        createEmployeeSchema.parse({
          firstName: "Tariq",
          lastName: "ArchivedCheck",
          email: "tariq.archived@northstar-demo.io",
          employeeCode: "NS-9201",
          employmentType: "full_time",
          workArrangement: "remote",
          employmentStatus: "active",
          startOnboarding: false,
          overrideDuplicate: false,
        }),
        authedClient,
      );

      await archiveEmployee(ctx, created.employee.id, authedClient);

      const dupCheck = await checkEmployeeDuplicates(
        ctx,
        {
          email: "TARIQ.ARCHIVED@northstar-demo.io",
          phone: null,
          employeeCode: null,
          fullName: "Tariq ArchivedCheck",
          excludeId: null,
        },
        authedClient,
      );

      expect(dupCheck.hasBlocking).toBe(false);
      expect(dupCheck.hasWarnings).toBe(true);
      expect(dupCheck.matches.some((m) => m.isArchived)).toBe(true);

      const restored = await restoreEmployee(
        ctx,
        created.employee.id,
        authedClient,
      );
      expect(restored.deleted_at).toBeNull();
      expect(restored.employment_status).toBe("active");
    }, 30_000);

    it("clamps malformed query params safely and escapes formula cells in CSV export", async () => {
      const { createEmployee, exportEmployeesCsv, listEmployees } =
        await import("@/services/employee.service");

      await createEmployee(
        ctx,
        createEmployeeSchema.parse({
          firstName: "=SUM(1,2)",
          lastName: "FormulaTest",
          email: "formula.safe@northstar-demo.io",
          employeeCode: "NS-9301",
          employmentType: "contract",
          workArrangement: "remote",
          employmentStatus: "active",
          startOnboarding: false,
          overrideDuplicate: false,
        }),
        authedClient,
      );

      const clamped = parseEmployeeListParams(
        new URLSearchParams("page=-5&pageSize=9999&sort=drop_table"),
      );
      expect(clamped.page).toBe(1);
      expect(clamped.pageSize).toBe(50);
      expect(clamped.sortBy).toBe("created_at");

      const listRes = await listEmployees(ctx, clamped, authedClient);
      expect(listRes.data.length).toBeGreaterThan(0);
      expect(listRes.data.length).toBeLessThanOrEqual(50);

      const csv = await exportEmployeesCsv(
        ctx,
        parseEmployeeListParams(new URLSearchParams("search=formula.safe")),
        authedClient,
      );
      expect(csv).toContain("'=SUM(1,2) FormulaTest");
    }, 30_000);
  },
);
