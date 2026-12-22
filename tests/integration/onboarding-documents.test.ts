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

function makeMinimalPdfBytes(label: string): Uint8Array {
  const text = `%PDF-1.4\n% ${label}\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n`;
  return new TextEncoder().encode(text);
}

describe.skipIf(!hasSupabaseEnv)(
  "Onboarding stage gates & Document upload/verification integrity (Review Focus #2 & #4)",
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
      const email = `onb-docs-${runId}@northstar-test.local`;
      const password = `TestPass!${runId}99`;

      const { data: created, error: createErr } =
        await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { full_name: "Test HR Admin" },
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
        userName: "Test HR Admin",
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

    it("rejects spoofed MIME and >5MB uploads with 400 before writing to storage (Review Focus #2)", async () => {
      const { uploadDocument } = await import("@/services/document.service");
      const { ApiError } = await import("@/lib/permissions/guards");

      const [{ data: emp }, { data: docType }] = await Promise.all([
        admin
          .from("employees")
          .select("id")
          .eq("organization_id", orgId)
          .eq("employee_code", "NS-1004")
          .single(),
        admin
          .from("document_types")
          .select("id, name")
          .eq("organization_id", orgId)
          .limit(1)
          .single(),
      ]);

      expect(emp?.id).toBeTruthy();
      expect(docType?.id).toBeTruthy();

      const spoofedBytes = new TextEncoder().encode("<html>not a pdf</html>");
      await expect(
        uploadDocument(
          ctx,
          {
            employeeId: emp!.id,
            documentTypeId: docType!.id,
            title: "Spoofed PDF",
          },
          {
            buffer: spoofedBytes,
            fileName: "spoofed.pdf",
            mimeType: "application/pdf",
          },
          userClient,
        ),
      ).rejects.toMatchObject({
        name: ApiError.name,
        status: 400,
        code: "INVALID_FILE",
      });

      const oversized = new Uint8Array(5 * 1024 * 1024 + 128);
      oversized.set([0x25, 0x50, 0x44, 0x46, 0x2d], 0);
      await expect(
        uploadDocument(
          ctx,
          {
            employeeId: emp!.id,
            documentTypeId: docType!.id,
            title: "Oversized PDF",
          },
          {
            buffer: oversized,
            fileName: "huge.pdf",
            mimeType: "application/pdf",
          },
          userClient,
        ),
      ).rejects.toMatchObject({
        name: ApiError.name,
        status: 400,
        code: "INVALID_FILE",
      });

      const { data: listed } = await admin.storage
        .from("employee-documents")
        .list(`${orgId}/${emp!.id}`);
      expect(listed ?? []).toHaveLength(0);
    });

    it("uploads valid PDF, creates immutable versions, signs URL, and rolls up approval count (Review Focus #2)", async () => {
      const { uploadDocument, getDocumentSignedUrl, approveDocument } =
        await import("@/services/document.service");

      const { data: emp } = await admin
        .from("employees")
        .select("id")
        .eq("organization_id", orgId)
        .eq("employee_code", "NS-1001")
        .single();

      // Find a mandatory requirement for Bilal Mahmood that is currently missing/unapproved
      const { data: reqs } = await admin
        .from("employee_document_requirements")
        .select("document_type_id")
        .eq("organization_id", orgId)
        .eq("employee_id", emp!.id)
        .eq("is_mandatory", true)
        .eq("is_active", true);

      const { data: existingDocs } = await admin
        .from("employee_documents")
        .select("document_type_id, status")
        .eq("organization_id", orgId)
        .eq("employee_id", emp!.id)
        .is("archived_at", null);

      const approvedTypeIds = new Set(
        (existingDocs ?? [])
          .filter((d) => d.status === "approved" || d.status === "expiring_soon")
          .map((d) => d.document_type_id),
      );
      const targetReq = (reqs ?? []).find(
        (r) => !approvedTypeIds.has(r.document_type_id),
      );
      expect(targetReq?.document_type_id).toBeTruthy();

      const { data: beforeOnb } = await admin
        .from("onboarding_records")
        .select("id, approved_document_count")
        .eq("organization_id", orgId)
        .eq("employee_id", emp!.id)
        .single();

      // Upload v1
      const v1 = await uploadDocument(
        ctx,
        {
          employeeId: emp!.id,
          documentTypeId: targetReq!.document_type_id,
          title: "Verification Packet",
        },
        {
          buffer: makeMinimalPdfBytes("v1"),
          fileName: "packet-v1.pdf",
          mimeType: "application/pdf",
        },
        userClient,
      );

      expect(v1.version.version_number).toBeGreaterThanOrEqual(1);
      expect(v1.document.status).toBe("pending_review");

      // Upload v2 (replacement preserves v1)
      const v2 = await uploadDocument(
        ctx,
        {
          employeeId: emp!.id,
          documentTypeId: targetReq!.document_type_id,
          title: "Verification Packet",
          documentId: v1.document.id,
        },
        {
          buffer: makeMinimalPdfBytes("v2"),
          fileName: "packet-v2.pdf",
          mimeType: "application/pdf",
        },
        userClient,
      );

      expect(v2.version.version_number).toBe(v1.version.version_number + 1);

      const { data: versions } = await admin
        .from("document_versions")
        .select("id, version_number")
        .eq("document_id", v1.document.id)
        .order("version_number", { ascending: true });
      expect((versions ?? []).length).toBeGreaterThanOrEqual(2);

      // Signed URL (5-min TTL)
      const signed = await getDocumentSignedUrl(
        ctx,
        v1.document.id,
        v2.version.id,
        userClient,
      );
      expect(signed.signedUrl).toContain("token=");
      expect(signed.expiresIn).toBe(300);

      // Approve and verify onboarding rollup
      const approved = await approveDocument(
        ctx,
        v1.document.id,
        { notes: "Verified in integration test" },
        userClient,
      );
      expect(approved.document.status).toBe("approved");
      expect(approved.onboarding?.approved_document_count).toBe(
        (beforeOnb?.approved_document_count ?? 0) + 1,
      );
    }, 30000);

    it("blocks stage transitions with exact missing documents (Review Focus #4)", async () => {
      const { transitionOnboardingStage } = await import(
        "@/services/onboarding.service"
      );
      const { ApiError } = await import("@/lib/permissions/guards");

      const { data: emp } = await admin
        .from("employees")
        .select("id")
        .eq("organization_id", orgId)
        .eq("employee_code", "NS-1001")
        .single();

      const { data: onb } = await admin
        .from("onboarding_records")
        .select("id, current_stage")
        .eq("organization_id", orgId)
        .eq("employee_id", emp!.id)
        .single();

      expect(onb?.id).toBeTruthy();

      try {
        await transitionOnboardingStage(
          ctx,
          onb!.id,
          "verification_complete",
          null,
          userClient,
        );
        throw new Error("Expected transition to be blocked");
      } catch (err) {
        expect(err).toBeInstanceOf(ApiError);
        const apiErr = err as InstanceType<typeof ApiError>;
        expect(apiErr.status).toBe(400);
        expect(apiErr.code).toBe("TRANSITION_BLOCKED");
        expect(apiErr.message).toMatch(/Mandatory documents not yet compliant/i);
      }
    });

    it("regresses account_setup to documents_pending when a mandatory doc is rejected (Review Focus #4)", async () => {
      const { rejectDocument } = await import("@/services/document.service");

      const { data: sofia } = await admin
        .from("employees")
        .select("id")
        .eq("organization_id", orgId)
        .eq("employee_code", "NS-1006")
        .single();

      const { data: onbBefore } = await admin
        .from("onboarding_records")
        .select("id, current_stage")
        .eq("organization_id", orgId)
        .eq("employee_id", sofia!.id)
        .single();

      expect(onbBefore?.current_stage).toBe("account_setup");

      const { data: mandatoryDoc } = await admin
        .from("employee_documents")
        .select("id")
        .eq("organization_id", orgId)
        .eq("employee_id", sofia!.id)
        .eq("status", "approved")
        .is("archived_at", null)
        .limit(1)
        .single();

      expect(mandatoryDoc?.id).toBeTruthy();

      const rejected = await rejectDocument(
        ctx,
        mandatoryDoc!.id,
        {
          decision: "rejected",
          reason: "Scan is blurry — please re-upload clear copy",
        },
        userClient,
      );

      expect(rejected.document.status).toBe("rejected");
      expect(rejected.onboarding?.current_stage).toBe("documents_pending");
    });

    it("keeps completed employee active on doc rejection and enforces audited reopen (Review Focus #4)", async () => {
      const { rejectDocument } = await import("@/services/document.service");
      const { transitionOnboardingStage } = await import(
        "@/services/onboarding.service"
      );
      const { ApiError } = await import("@/lib/permissions/guards");

      // Complete Hannah Lindholm (NS-1004, ready_to_join) first so we have a real completed onboarding record
      const { data: hannah } = await admin
        .from("employees")
        .select("id, employment_status")
        .eq("organization_id", orgId)
        .eq("employee_code", "NS-1004")
        .single();

      const { data: hannahOnb } = await admin
        .from("onboarding_records")
        .select("id, current_stage, reopened_count")
        .eq("organization_id", orgId)
        .eq("employee_id", hannah!.id)
        .single();

      expect(hannahOnb?.current_stage).toBe("ready_to_join");

      await transitionOnboardingStage(
        ctx,
        hannahOnb!.id,
        "completed",
        null,
        userClient,
      );

      const { data: onbBefore } = await admin
        .from("onboarding_records")
        .select("id, current_stage, reopened_count")
        .eq("id", hannahOnb!.id)
        .single();

      expect(onbBefore?.current_stage).toBe("completed");

      const { data: doc } = await admin
        .from("employee_documents")
        .select("id")
        .eq("organization_id", orgId)
        .eq("employee_id", hannah!.id)
        .is("archived_at", null)
        .limit(1)
        .single();

      if (doc) {
        const res = await rejectDocument(
          ctx,
          doc.id,
          { decision: "replacement_requested", reason: "Annual refresh" },
          userClient,
        );
        // Completed record must NOT regress
        expect(res.onboarding?.current_stage).toBe("completed");
      }

      const { data: empAfterReject } = await admin
        .from("employees")
        .select("employment_status")
        .eq("id", hannah!.id)
        .single();
      expect(empAfterReject?.employment_status).toBe("active");

      // Dragging backward without reopen reason must fail
      await expect(
        transitionOnboardingStage(
          ctx,
          onbBefore!.id,
          "documents_pending",
          null,
          userClient,
        ),
      ).rejects.toMatchObject({
        name: ApiError.name,
        status: 400,
        code: "TRANSITION_BLOCKED",
      });

      // Explicit Reopen with reason reverts employee to onboarding and increments reopened_count
      const reopened = await transitionOnboardingStage(
        ctx,
        onbBefore!.id,
        "documents_pending",
        "Compliance audit requires updated signed policy",
        userClient,
      );

      expect(reopened.current_stage).toBe("documents_pending");
      expect(reopened.reopened_count).toBe((onbBefore?.reopened_count ?? 0) + 1);

      const { data: empAfterReopen } = await admin
        .from("employees")
        .select("employment_status")
        .eq("id", hannah!.id)
        .single();
      expect(empAfterReopen?.employment_status).toBe("onboarding");
    });
  },
);
