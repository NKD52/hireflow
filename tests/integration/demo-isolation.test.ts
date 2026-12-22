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
  "Demo workspace tenant isolation, RBAC persona scoping, and reset (Review Focus #3)",
  () => {
    let admin: SupabaseClient<Database>;
    let userAId = "";
    let userBId = "";
    let nonDemoUserId = "";
    let orgAId = "";
    let orgBId = "";
    let nonDemoOrgId = "";
    let clientA: SupabaseClient<Database>;
    let clientB: SupabaseClient<Database>;

    beforeAll(async () => {
      const { createDemoWorkspace } = await import("@/services/demo.service");

      admin = createClient<Database>(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      });

      const runId = crypto.randomUUID().slice(0, 8);
      const password = `TestPass!${runId}99`;

      const createSignedInUser = async (label: string) => {
        const email = `demo-iso-${label}-${runId}@northstar-test.local`;
        const { data: created, error: createErr } =
          await admin.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: { full_name: `Test ${label}` },
          });
        if (createErr || !created.user) {
          throw new Error(
            `Failed to create test user ${label}: ${createErr?.message}`,
          );
        }

        const anon = createClient<Database>(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        const { data: signInData, error: signInErr } =
          await anon.auth.signInWithPassword({ email, password });
        if (signInErr || !signInData.session) {
          throw new Error(
            `Failed to sign in test user ${label}: ${signInErr?.message}`,
          );
        }

        return {
          userId: created.user.id,
          accessToken: signInData.session.access_token,
        };
      };

      const [userA, userB, userNonDemo] = await Promise.all([
        createSignedInUser("a"),
        createSignedInUser("b"),
        createSignedInUser("prod"),
      ]);

      userAId = userA.userId;
      userBId = userB.userId;
      nonDemoUserId = userNonDemo.userId;

      clientA = createAuthedClient(userA.accessToken);
      clientB = createAuthedClient(userB.accessToken);

      const [wsA, wsB] = await Promise.all([
        createDemoWorkspace(userAId),
        createDemoWorkspace(userBId),
      ]);
      orgAId = wsA.orgId;
      orgBId = wsB.orgId;

      const { data: prodOrg, error: prodOrgErr } = await admin
        .from("organizations")
        .insert({
          name: `Prod Org ${runId}`,
          slug: `prod-org-${runId}`,
          is_demo: false,
        })
        .select("id")
        .single();

      if (prodOrgErr || !prodOrg) {
        throw new Error(
          `Failed to create non-demo organization: ${prodOrgErr?.message}`,
        );
      }
      nonDemoOrgId = prodOrg.id;

      await admin.from("organization_members").insert({
        organization_id: nonDemoOrgId,
        user_id: nonDemoUserId,
        role: "admin",
      });
    }, 60_000);

    afterAll(async () => {
      if (!admin) return;

      for (const orgId of [orgAId, orgBId, nonDemoOrgId].filter(Boolean)) {
        await admin.from("organizations").delete().eq("id", orgId);
      }
      for (const userId of [userAId, userBId, nonDemoUserId].filter(Boolean)) {
        await admin.auth.admin.deleteUser(userId);
      }
    }, 30_000);

    it("enforces strict cross-tenant RLS isolation between two demo workspaces", async () => {
      const [{ data: aEmployees, error: aErr }, { data: bEmployees, error: bErr }] =
        await Promise.all([
          clientA
            .from("employees")
            .select("id, organization_id")
            .eq("organization_id", orgBId),
          clientB
            .from("employees")
            .select("id, organization_id")
            .eq("organization_id", orgAId),
        ]);

      expect(aErr).toBeNull();
      expect(bErr).toBeNull();
      expect(aEmployees).toEqual([]);
      expect(bEmployees).toEqual([]);

      const [{ count: ownCountA }, { count: ownCountB }] = await Promise.all([
        clientA
          .from("employees")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", orgAId),
        clientB
          .from("employees")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", orgBId),
      ]);

      expect(ownCountA).toBe(120);
      expect(ownCountB).toBe(120);
    });

    it("rejects switchDemoRole with 403 for non-demo workspaces", async () => {
      const { switchDemoRole } = await import("@/services/demo.service");
      const { ApiError } = await import("@/lib/permissions/guards");

      const nonDemoCtx: SessionContext = {
        userId: nonDemoUserId,
        orgId: nonDemoOrgId,
        role: "admin",
        employeeId: null,
        isDemo: false,
        orgName: "Prod Org",
      };

      await expect(switchDemoRole(nonDemoCtx, "hr_manager")).rejects.toMatchObject({
        name: ApiError.name,
        status: 403,
        code: "FORBIDDEN",
      });

      // Even if caller spoofs isDemo=true in context, DB verification must still reject with 403
      await expect(
        switchDemoRole({ ...nonDemoCtx, isDemo: true }, "employee"),
      ).rejects.toMatchObject({
        name: ApiError.name,
        status: 403,
        code: "FORBIDDEN",
      });
    });

    it("scopes demo employee persona strictly to Amina Tariq via RLS", async () => {
      const { switchDemoRole } = await import("@/services/demo.service");

      const { data: member } = await admin
        .from("organization_members")
        .select("employee_id")
        .eq("organization_id", orgAId)
        .eq("user_id", userAId)
        .single();

      expect(member?.employee_id).toBeTruthy();

      const demoCtxA: SessionContext = {
        userId: userAId,
        orgId: orgAId,
        role: "admin",
        employeeId: member?.employee_id ?? null,
        isDemo: true,
        orgName: "Northstar Industries",
      };

      const switched = await switchDemoRole(demoCtxA, "employee");
      expect(switched.role).toBe("employee");

      const { data: visibleEmployees, error: empErr } = await clientA
        .from("employees")
        .select("id, employee_code, first_name, last_name, email");

      expect(empErr).toBeNull();
      expect(visibleEmployees).toHaveLength(1);
      expect(visibleEmployees?.[0]).toMatchObject({
        id: member?.employee_id,
        employee_code: "NS-1003",
        first_name: "Amina",
        last_name: "Tariq",
        email: "amina.tariq@northstar-demo.io",
      });

      const { data: visibleLogs, error: logErr } = await clientA
        .from("activity_logs")
        .select("id")
        .limit(5);

      expect(logErr).toBeNull();
      expect(visibleLogs).toEqual([]);
    });

    it("resets demo workspace data, removes custom rows, and restores admin role", async () => {
      const { resetDemoWorkspace } = await import("@/services/demo.service");

      const { data: dept } = await admin
        .from("departments")
        .select("id")
        .eq("organization_id", orgAId)
        .limit(1)
        .single();

      const { data: pos } = await admin
        .from("positions")
        .select("id")
        .eq("organization_id", orgAId)
        .limit(1)
        .single();

      const customCode = "NS-9999";
      const { error: insertErr } = await admin.from("employees").insert({
        organization_id: orgAId,
        employee_code: customCode,
        first_name: "Temp",
        last_name: "Mutation",
        email: "temp.mutation@northstar-demo.io",
        department_id: dept?.id ?? null,
        position_id: pos?.id ?? null,
        employment_status: "active",
      });
      expect(insertErr).toBeNull();

      const demoCtxA: SessionContext = {
        userId: userAId,
        orgId: orgAId,
        role: "employee",
        employeeId: null,
        isDemo: true,
        orgName: "Northstar Industries",
      };

      const result = await resetDemoWorkspace(demoCtxA);
      expect(result).toEqual({ ok: true });

      const [
        { data: customRow },
        { count: totalEmployees },
        { data: restoredMember },
        { data: demoMeta },
      ] = await Promise.all([
        admin
          .from("employees")
          .select("id")
          .eq("organization_id", orgAId)
          .eq("employee_code", customCode)
          .maybeSingle(),
        admin
          .from("employees")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", orgAId),
        admin
          .from("organization_members")
          .select("role, employee_id")
          .eq("organization_id", orgAId)
          .eq("user_id", userAId)
          .single(),
        admin
          .from("demo_workspaces")
          .select("storage_bytes_used")
          .eq("organization_id", orgAId)
          .single(),
      ]);

      expect(customRow).toBeNull();
      expect(totalEmployees).toBe(120);
      expect(restoredMember?.role).toBe("admin");
      expect(restoredMember?.employee_id).toBeTruthy();
      expect(demoMeta?.storage_bytes_used).toBe(0);
    }, 30_000);
  },
);
