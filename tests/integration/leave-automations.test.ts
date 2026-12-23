import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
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
  "Leave atomic RPCs & Scheduled Automations idempotency",
  () => {
    let admin: SupabaseClient<Database>;
    let userClient: SupabaseClient<Database>;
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
      const email = `leave-auto-${runId}@northstar-test.local`;
      const password = `TestPass!${runId}99`;

      const { data: created, error: createErr } =
        await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { full_name: "Leave Test Admin" },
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

      userClient = createAuthedClient(signInData.session.access_token);

      const ws = await createDemoWorkspace(userId);
      orgId = ws.orgId;

      ctx = {
        userId,
        orgId,
        role: "admin",
        employeeId: null,
        isDemo: true,
        orgName: "Northstar Industries",
        userName: "Leave Test Admin",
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

    it("enforces atomic double-approval idempotency and refunds balance on cancel", async () => {
      const { approveLeaveRequest, cancelLeaveRequest } = await import(
        "@/services/leave.service"
      );

      // Locate Usman Qureshi (NS-1005) and his seeded pending Annual Leave request
      const { data: usman } = await admin
        .from("employees")
        .select("id")
        .eq("organization_id", orgId)
        .eq("employee_code", "NS-1005")
        .single();
      expect(usman?.id).toBeTruthy();

      const { data: pendingReq } = await admin
        .from("leave_requests")
        .select("id, leave_type_id, start_date, working_days, status")
        .eq("organization_id", orgId)
        .eq("employee_id", usman!.id)
        .eq("status", "pending")
        .limit(1)
        .single();
      expect(pendingReq?.id).toBeTruthy();

      const reqYear = Number(pendingReq!.start_date.slice(0, 4));
      const { data: balBefore } = await admin
        .from("leave_balances")
        .select("id, used_days, remaining_days")
        .eq("organization_id", orgId)
        .eq("employee_id", usman!.id)
        .eq("leave_type_id", pendingReq!.leave_type_id)
        .eq("year", reqYear)
        .single();
      expect(balBefore).toBeTruthy();

      // Fire two concurrent approvals + one sequential re-approval
      const [first, second] = await Promise.all([
        approveLeaveRequest(ctx, pendingReq!.id, userClient),
        approveLeaveRequest(ctx, pendingReq!.id, userClient),
      ]);
      const third = await approveLeaveRequest(ctx, pendingReq!.id, userClient);

      expect(first.status).toBe("approved");
      expect(second.status).toBe("approved");
      expect(third.status).toBe("approved");

      // Balance must be deducted ONCE (no double-deduction)
      const { data: balAfterApprove } = await admin
        .from("leave_balances")
        .select("used_days, remaining_days")
        .eq("id", balBefore!.id)
        .single();

      expect(balAfterApprove?.used_days).toBe(
        balBefore!.used_days + pendingReq!.working_days,
      );
      expect(balAfterApprove?.remaining_days).toBe(
        balBefore!.remaining_days - pendingReq!.working_days,
      );

      // Cancel the approved request and confirm atomic paid balance refund
      const cancelled = await cancelLeaveRequest(ctx, pendingReq!.id, userClient);
      expect(cancelled.status).toBe("cancelled");

      const { data: balAfterCancel } = await admin
        .from("leave_balances")
        .select("used_days, remaining_days")
        .eq("id", balBefore!.id)
        .single();

      expect(balAfterCancel?.used_days).toBe(balBefore!.used_days);
      expect(balAfterCancel?.remaining_days).toBe(balBefore!.remaining_days);
    }, 30_000);

    it("rejects balance overdraft at both service and atomic SQL RPC levels", async () => {
      const { approveLeaveRequest, createLeaveRequest } = await import(
        "@/services/leave.service"
      );
      const { ApiError } = await import("@/lib/permissions/guards");

      const { data: emp } = await admin
        .from("employees")
        .select("id")
        .eq("organization_id", orgId)
        .eq("employee_code", "NS-1005")
        .single();

      const { data: sickType } = await admin
        .from("leave_types")
        .select("id")
        .eq("organization_id", orgId)
        .eq("name", "Sick Leave")
        .single();

      expect(emp?.id).toBeTruthy();
      expect(sickType?.id).toBeTruthy();

      const currentYear = new Date().getUTCFullYear();
      const { data: bal } = await admin
        .from("leave_balances")
        .select("id, remaining_days, used_days")
        .eq("organization_id", orgId)
        .eq("employee_id", emp!.id)
        .eq("leave_type_id", sickType!.id)
        .eq("year", currentYear)
        .single();
      expect(bal).toBeTruthy();

      // 1. Service-level createLeaveRequest rejects overdraft
      await expect(
        createLeaveRequest(
          ctx,
          {
            employeeId: emp!.id,
            leaveTypeId: sickType!.id,
            startDate: `${currentYear}-01-05`,
            endDate: `${currentYear}-02-20`,
            reason: "Exceeds remaining sick balance",
          },
          userClient,
        ),
      ).rejects.toMatchObject({
        name: ApiError.name,
        status: 400,
        code: "INSUFFICIENT_BALANCE",
      });

      // 2. Direct pending row with working_days > remaining_days is rejected by approve_leave_request RPC
      const overdraftDays = bal!.remaining_days + 5;
      const { data: overdraftReq, error: insertErr } = await admin
        .from("leave_requests")
        .insert({
          organization_id: orgId,
          employee_id: emp!.id,
          leave_type_id: sickType!.id,
          start_date: `${currentYear}-10-05`,
          end_date: `${currentYear}-10-25`,
          working_days: overdraftDays,
          status: "pending",
          reason: "Direct RPC overdraft guard test",
        })
        .select("id")
        .single();
      expect(insertErr).toBeNull();
      expect(overdraftReq?.id).toBeTruthy();

      await expect(
        approveLeaveRequest(ctx, overdraftReq!.id, userClient),
      ).rejects.toMatchObject({
        name: ApiError.name,
        status: 400,
      });

      // Confirm request remained pending and balance untouched
      const [{ data: reqAfter }, { data: balAfter }] = await Promise.all([
        admin
          .from("leave_requests")
          .select("status")
          .eq("id", overdraftReq!.id)
          .single(),
        admin
          .from("leave_balances")
          .select("used_days, remaining_days")
          .eq("id", bal!.id)
          .single(),
      ]);

      expect(reqAfter?.status).toBe("pending");
      expect(balAfter?.used_days).toBe(bal!.used_days);
      expect(balAfter?.remaining_days).toBe(bal!.remaining_days);
    }, 30_000);

    it("executes run_scheduled_automations idempotently on repeated same-day runs", async () => {
      const firstRun = await userClient.rpc("run_scheduled_automations", {
        p_org_id: orgId,
        p_actor_id: userId,
      });
      expect(firstRun.error).toBeNull();

      const firstPayload = firstRun.data as {
        executed: number;
        skipped: number;
        details: unknown[];
      };
      expect(firstPayload.executed).toBeGreaterThan(0);

      const { count: countAfterFirst } = await admin
        .from("automation_executions")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", orgId);

      // Second run on the same day must execute 0 new items and skip all previously executed items
      const secondRun = await userClient.rpc("run_scheduled_automations", {
        p_org_id: orgId,
        p_actor_id: userId,
      });
      expect(secondRun.error).toBeNull();

      const secondPayload = secondRun.data as {
        executed: number;
        skipped: number;
        details: unknown[];
      };
      expect(secondPayload.executed).toBe(0);
      expect(secondPayload.skipped).toBeGreaterThanOrEqual(firstPayload.executed);

      const { count: countAfterSecond } = await admin
        .from("automation_executions")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", orgId);

      expect(countAfterSecond).toBe(countAfterFirst);
    }, 30_000);
  },
);
