import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/permissions/guards";
import { canPerformAction } from "@/lib/permissions/rbac";
import {
  MAX_UPLOAD_BYTES,
  validateUploadMagicBytes,
} from "@/lib/utils/file-magic";
import { computeDocumentExpiryStatus } from "@/lib/domain/document-expiry";
import type {
  DocumentReviewDecision,
  DocumentStatus,
  OnboardingStage,
  SessionContext,
} from "@/types/domain";
import type { Database } from "@/types/database";
import type {
  DocumentApproveInput,
  DocumentListQuery,
  DocumentRejectInput,
  DocumentUpdateInput,
  DocumentUploadMeta,
  PositionRequirementUpsertInput,
} from "@/lib/validations/document";

const STORAGE_BUCKET = "employee-documents";
const SIGNED_URL_TTL_SECONDS = 300; // 5 minutes

export interface DocumentListItem {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  employeeEmail: string;
  documentTypeId: string;
  documentTypeName: string;
  category: string;
  title: string;
  status: DocumentStatus;
  expiresAt: string | null;
  archivedAt: string | null;
  currentVersionId: string | null;
  versionNumber: number;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  latestReviewDecision: DocumentReviewDecision | null;
  latestReviewReason: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface DocumentListResponse {
  items: DocumentListItem[];
  total: number;
  page: number;
  pageSize: number;
  counts: {
    all: number;
    pendingReview: number;
    approved: number;
    rejected: number;
    expiringOrExpired: number;
  };
  filters: {
    categories: string[];
    documentTypes: Array<{
      id: string;
      name: string;
      category: string;
      requiresExpiration: boolean;
    }>;
    employees: Array<{
      id: string;
      fullName: string;
      employeeCode: string;
    }>;
  };
}

export interface DocumentVersionItem {
  id: string;
  versionNumber: number;
  fileName: string;
  storagePath: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadedByName: string | null;
  createdAt: string;
}

export interface DocumentReviewItem {
  id: string;
  versionId: string | null;
  reviewerName: string | null;
  decision: DocumentReviewDecision;
  reason: string | null;
  createdAt: string;
}

export interface ChecklistRequirementItem {
  requirementId: string;
  documentTypeId: string;
  documentTypeName: string;
  category: string;
  isMandatory: boolean;
  requiresExpiration: boolean;
  documentId: string | null;
  title: string;
  status: DocumentStatus;
  expiresAt: string | null;
}

export interface DocumentDetailResponse {
  document: DocumentListItem;
  versions: DocumentVersionItem[];
  reviews: DocumentReviewItem[];
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
    email: string;
    employmentStatus: string;
    departmentName: string | null;
    positionTitle: string | null;
    joiningDate: string | null;
  };
  onboarding: {
    id: string;
    currentStage: OnboardingStage;
    progressPercentage: number;
    requiredDocumentCount: number;
    approvedDocumentCount: number;
  } | null;
  checklist: ChecklistRequirementItem[];
}

async function getClient(
  client?: SupabaseClient<Database>,
): Promise<SupabaseClient<Database>> {
  return client ?? (await createClient());
}

function sanitizeFileName(name: string): string {
  const base = name.replace(/^.*[\\/]/, "").trim();
  const safe = base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
  return safe || "document.pdf";
}

async function recalculateEmployeeOnboarding(
  supabase: SupabaseClient<Database>,
  orgId: string,
  employeeId: string,
): Promise<Database["public"]["Tables"]["onboarding_records"]["Row"] | null> {
  const { data: onboarding } = await supabase
    .from("onboarding_records")
    .select("id")
    .eq("organization_id", orgId)
    .eq("employee_id", employeeId)
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!onboarding) {
    return null;
  }

  const { data: recalculated, error } = await supabase.rpc(
    "recalculate_onboarding_summary",
    { p_onboarding_id: onboarding.id },
  );

  if (error) {
    throw new ApiError(500, "RECALCULATE_FAILED", error.message);
  }

  return recalculated;
}

export async function listDocuments(
  ctx: SessionContext,
  query: Partial<DocumentListQuery> = {},
  client?: SupabaseClient<Database>,
): Promise<DocumentListResponse> {
  const supabase = await getClient(client);
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 50;
  const includeArchived = query.includeArchived === "true";

  let docQuery = supabase
    .from("employee_documents")
    .select("*")
    .eq("organization_id", ctx.orgId)
    .order("updated_at", { ascending: false });

  if (!includeArchived) {
    docQuery = docQuery.is("archived_at", null);
  }
  if (query.employeeId) {
    docQuery = docQuery.eq("employee_id", query.employeeId);
  }

  const [
    { data: docs, error: docErr },
    { data: employees, error: empErr },
    { data: documentTypes, error: dtErr },
  ] = await Promise.all([
    docQuery,
    supabase
      .from("employees")
      .select("id, employee_code, full_name, email")
      .eq("organization_id", ctx.orgId)
      .is("deleted_at", null)
      .order("full_name", { ascending: true }),
    supabase
      .from("document_types")
      .select("id, name, category, requires_expiration, default_expiry_warning_days")
      .eq("organization_id", ctx.orgId)
      .order("name", { ascending: true }),
  ]);

  if (docErr) {
    throw new ApiError(500, "DOCUMENTS_LIST_FAILED", docErr.message);
  }
  if (empErr) {
    throw new ApiError(500, "EMPLOYEES_FETCH_FAILED", empErr.message);
  }
  if (dtErr) {
    throw new ApiError(500, "DOCUMENT_TYPES_FETCH_FAILED", dtErr.message);
  }

  const docIds = (docs ?? []).map((d) => d.id);
  const versionIds = (docs ?? [])
    .map((d) => d.current_version_id)
    .filter((id): id is string => Boolean(id));

  const [{ data: versions }, { data: reviews }] = await Promise.all([
    versionIds.length > 0
      ? supabase
          .from("document_versions")
          .select("id, version_number, file_name, mime_type, file_size_bytes")
          .in("id", versionIds)
      : Promise.resolve({ data: [] }),
    docIds.length > 0
      ? supabase
          .from("document_reviews")
          .select("document_id, decision, reason, created_at")
          .in("document_id", docIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const empMap = new Map((employees ?? []).map((e) => [e.id, e]));
  const dtMap = new Map((documentTypes ?? []).map((dt) => [dt.id, dt]));
  const versionMap = new Map((versions ?? []).map((v) => [v.id, v]));
  const latestReviewMap = new Map<
    string,
    { decision: DocumentReviewDecision; reason: string | null }
  >();

  for (const rev of reviews ?? []) {
    if (!latestReviewMap.has(rev.document_id)) {
      latestReviewMap.set(rev.document_id, {
        decision: rev.decision,
        reason: rev.reason,
      });
    }
  }

  const allItems: DocumentListItem[] = [];
  for (const doc of docs ?? []) {
    const emp = empMap.get(doc.employee_id);
    if (!emp) continue;
    const dt = dtMap.get(doc.document_type_id);
    const ver = doc.current_version_id
      ? versionMap.get(doc.current_version_id)
      : undefined;
    const latestReview = latestReviewMap.get(doc.id);

    const effectiveStatus = computeDocumentExpiryStatus(
      doc.status,
      doc.expires_at,
      dt?.default_expiry_warning_days ?? 30,
    );

    allItems.push({
      id: doc.id,
      employeeId: emp.id,
      employeeCode: emp.employee_code,
      employeeName: emp.full_name,
      employeeEmail: emp.email,
      documentTypeId: doc.document_type_id,
      documentTypeName: dt?.name ?? "Document",
      category: dt?.category ?? "General",
      title: doc.title,
      status: effectiveStatus,
      expiresAt: doc.expires_at,
      archivedAt: doc.archived_at,
      currentVersionId: doc.current_version_id,
      versionNumber: ver?.version_number ?? 0,
      fileName: ver?.file_name ?? null,
      mimeType: ver?.mime_type ?? null,
      fileSizeBytes: ver?.file_size_bytes ?? null,
      latestReviewDecision: latestReview?.decision ?? null,
      latestReviewReason: latestReview?.reason ?? null,
      updatedAt: doc.updated_at,
      createdAt: doc.created_at,
    });
  }

  const counts = {
    all: allItems.length,
    pendingReview: allItems.filter(
      (i) => i.status === "pending_review" || i.status === "uploaded",
    ).length,
    approved: allItems.filter((i) => i.status === "approved").length,
    rejected: allItems.filter((i) => i.status === "rejected").length,
    expiringOrExpired: allItems.filter(
      (i) => i.status === "expiring_soon" || i.status === "expired",
    ).length,
  };

  let filtered = allItems;
  if (query.status) {
    filtered = filtered.filter((i) => i.status === query.status);
  }
  if (query.category && query.category !== "all") {
    filtered = filtered.filter((i) => i.category === query.category);
  }
  if (query.expiry === "expiring_soon") {
    filtered = filtered.filter((i) => i.status === "expiring_soon");
  } else if (query.expiry === "expired") {
    filtered = filtered.filter((i) => i.status === "expired");
  } else if (query.expiry === "has_expiry") {
    filtered = filtered.filter((i) => Boolean(i.expiresAt));
  }
  if (query.search) {
    const needle = query.search.toLowerCase();
    filtered = filtered.filter((i) =>
      [
        i.title,
        i.documentTypeName,
        i.category,
        i.employeeName,
        i.employeeCode,
        i.fileName ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }

  const start = (page - 1) * pageSize;
  const paged = filtered.slice(start, start + pageSize);
  const categories = Array.from(
    new Set((documentTypes ?? []).map((dt) => dt.category)),
  ).sort();

  return {
    items: paged,
    total: filtered.length,
    page,
    pageSize,
    counts,
    filters: {
      categories,
      documentTypes: (documentTypes ?? []).map((dt) => ({
        id: dt.id,
        name: dt.name,
        category: dt.category,
        requiresExpiration: dt.requires_expiration,
      })),
      employees: (employees ?? []).map((e) => ({
        id: e.id,
        fullName: e.full_name,
        employeeCode: e.employee_code,
      })),
    },
  };
}

export async function getDocumentDetail(
  ctx: SessionContext,
  documentId: string,
  client?: SupabaseClient<Database>,
): Promise<DocumentDetailResponse> {
  const supabase = await getClient(client);

  const { data: doc, error: docErr } = await supabase
    .from("employee_documents")
    .select("*")
    .eq("id", documentId)
    .eq("organization_id", ctx.orgId)
    .maybeSingle();

  if (docErr) {
    throw new ApiError(500, "DOCUMENT_FETCH_FAILED", docErr.message);
  }
  if (!doc) {
    throw new ApiError(404, "NOT_FOUND", "Document not found");
  }

  const [
    { data: emp, error: empErr },
    { data: dt },
    { data: versions },
    { data: reviews },
    { data: profiles },
    { data: departments },
    { data: positions },
    { data: onboarding },
    { data: requirements },
    { data: siblingDocs },
    { data: allDocTypes },
  ] = await Promise.all([
    supabase
      .from("employees")
      .select(
        "id, employee_code, full_name, email, employment_status, department_id, position_id, joining_date",
      )
      .eq("id", doc.employee_id)
      .single(),
    supabase
      .from("document_types")
      .select("*")
      .eq("id", doc.document_type_id)
      .single(),
    supabase
      .from("document_versions")
      .select("*")
      .eq("document_id", doc.id)
      .order("version_number", { ascending: false }),
    supabase
      .from("document_reviews")
      .select("*")
      .eq("document_id", doc.id)
      .order("created_at", { ascending: false }),
    supabase.from("profiles").select("id, full_name, email"),
    supabase
      .from("departments")
      .select("id, name")
      .eq("organization_id", ctx.orgId),
    supabase
      .from("positions")
      .select("id, title")
      .eq("organization_id", ctx.orgId),
    supabase
      .from("onboarding_records")
      .select(
        "id, current_stage, progress_percentage, required_document_count, approved_document_count",
      )
      .eq("organization_id", ctx.orgId)
      .eq("employee_id", doc.employee_id)
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("employee_document_requirements")
      .select("*")
      .eq("organization_id", ctx.orgId)
      .eq("employee_id", doc.employee_id)
      .eq("is_active", true),
    supabase
      .from("employee_documents")
      .select("*")
      .eq("organization_id", ctx.orgId)
      .eq("employee_id", doc.employee_id)
      .is("archived_at", null),
    supabase
      .from("document_types")
      .select("id, name, category, default_expiry_warning_days")
      .eq("organization_id", ctx.orgId),
  ]);

  if (empErr || !emp) {
    throw new ApiError(404, "EMPLOYEE_NOT_FOUND", "Employee not found");
  }

  const profileMap = new Map(
    (profiles ?? []).map((p) => [p.id, p.full_name ?? p.email ?? "User"]),
  );
  const deptMap = new Map((departments ?? []).map((d) => [d.id, d.name]));
  const posMap = new Map((positions ?? []).map((p) => [p.id, p.title]));
  const dtMap = new Map((allDocTypes ?? []).map((t) => [t.id, t]));
  const siblingDocMap = new Map(
    (siblingDocs ?? []).map((d) => [d.document_type_id, d]),
  );

  const currentVersion =
    (versions ?? []).find((v) => v.id === doc.current_version_id) ??
    (versions ?? [])[0];
  const latestReview = (reviews ?? [])[0];

  const effectiveStatus = computeDocumentExpiryStatus(
    doc.status,
    doc.expires_at,
    dt?.default_expiry_warning_days ?? 30,
  );

  const checklist: ChecklistRequirementItem[] = (requirements ?? [])
    .map((req) => {
      const reqDt = dtMap.get(req.document_type_id);
      const matchedDoc = siblingDocMap.get(req.document_type_id);
      const status = matchedDoc
        ? computeDocumentExpiryStatus(
            matchedDoc.status,
            matchedDoc.expires_at,
            reqDt?.default_expiry_warning_days ?? 30,
          )
        : ("missing" as DocumentStatus);

      return {
        requirementId: req.id,
        documentTypeId: req.document_type_id,
        documentTypeName: reqDt?.name ?? "Required Document",
        category: reqDt?.category ?? "General",
        isMandatory: req.is_mandatory,
        requiresExpiration: req.requires_expiration,
        documentId: matchedDoc?.id ?? null,
        title: matchedDoc?.title ?? reqDt?.name ?? "Required Document",
        status,
        expiresAt: matchedDoc?.expires_at ?? null,
      };
    })
    .sort((a, b) => {
      if (a.isMandatory !== b.isMandatory) return a.isMandatory ? -1 : 1;
      return a.documentTypeName.localeCompare(b.documentTypeName);
    });

  return {
    document: {
      id: doc.id,
      employeeId: emp.id,
      employeeCode: emp.employee_code,
      employeeName: emp.full_name,
      employeeEmail: emp.email,
      documentTypeId: doc.document_type_id,
      documentTypeName: dt?.name ?? "Document",
      category: dt?.category ?? "General",
      title: doc.title,
      status: effectiveStatus,
      expiresAt: doc.expires_at,
      archivedAt: doc.archived_at,
      currentVersionId: doc.current_version_id,
      versionNumber: currentVersion?.version_number ?? 0,
      fileName: currentVersion?.file_name ?? null,
      mimeType: currentVersion?.mime_type ?? null,
      fileSizeBytes: currentVersion?.file_size_bytes ?? null,
      latestReviewDecision: latestReview?.decision ?? null,
      latestReviewReason: latestReview?.reason ?? null,
      updatedAt: doc.updated_at,
      createdAt: doc.created_at,
    },
    versions: (versions ?? []).map((v) => ({
      id: v.id,
      versionNumber: v.version_number,
      fileName: v.file_name,
      storagePath: v.storage_path,
      mimeType: v.mime_type,
      fileSizeBytes: v.file_size_bytes,
      uploadedByName: v.uploaded_by
        ? (profileMap.get(v.uploaded_by) ?? "HR User")
        : "System",
      createdAt: v.created_at,
    })),
    reviews: (reviews ?? []).map((r) => ({
      id: r.id,
      versionId: r.version_id,
      reviewerName: r.reviewer_id
        ? (profileMap.get(r.reviewer_id) ?? "HR Reviewer")
        : "System",
      decision: r.decision,
      reason: r.reason,
      createdAt: r.created_at,
    })),
    employee: {
      id: emp.id,
      employeeCode: emp.employee_code,
      fullName: emp.full_name,
      email: emp.email,
      employmentStatus: emp.employment_status,
      departmentName: emp.department_id
        ? (deptMap.get(emp.department_id) ?? null)
        : null,
      positionTitle: emp.position_id
        ? (posMap.get(emp.position_id) ?? null)
        : null,
      joiningDate: emp.joining_date,
    },
    onboarding: onboarding
      ? {
          id: onboarding.id,
          currentStage: onboarding.current_stage,
          progressPercentage: onboarding.progress_percentage,
          requiredDocumentCount: onboarding.required_document_count,
          approvedDocumentCount: onboarding.approved_document_count,
        }
      : null,
    checklist,
  };
}

export async function uploadDocument(
  ctx: SessionContext,
  meta: DocumentUploadMeta,
  file: { buffer: Uint8Array; fileName: string; mimeType: string },
  client?: SupabaseClient<Database>,
) {
  const isSelf = ctx.employeeId === meta.employeeId;
  if (!canPerformAction(ctx.role, "upload_document", { isSelf })) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "You do not have permission to upload documents for this employee",
    );
  }

  // 1. Validate file magic bytes + 5MB size limit BEFORE touching Storage
  const magicCheck = validateUploadMagicBytes(
    file.buffer,
    file.mimeType,
    MAX_UPLOAD_BYTES,
  );
  if (!magicCheck.ok) {
    throw new ApiError(400, "INVALID_FILE", magicCheck.error);
  }

  const supabase = await getClient(client);

  // 2. Demo 25MB storage quota check BEFORE writing to Storage
  let demoWorkspaceRow: {
    id: string;
    storage_bytes_used: number;
    storage_limit_bytes: number;
  } | null = null;

  if (ctx.isDemo) {
    const admin = createAdminClient();
    const { data: demoWs } = await admin
      .from("demo_workspaces")
      .select("id, storage_bytes_used, storage_limit_bytes")
      .eq("organization_id", ctx.orgId)
      .maybeSingle();

    if (demoWs) {
      if (
        demoWs.storage_bytes_used + file.buffer.byteLength >
        demoWs.storage_limit_bytes
      ) {
        throw new ApiError(
          400,
          "DEMO_QUOTA_EXCEEDED",
          "Demo workspace 25 MB storage quota exceeded. Reset the demo workspace to free storage.",
        );
      }
      demoWorkspaceRow = demoWs;
    }
  }

  // 3. Verify employee & document type exist in tenant
  const [{ data: emp }, { data: docType }] = await Promise.all([
    supabase
      .from("employees")
      .select("id, full_name")
      .eq("id", meta.employeeId)
      .eq("organization_id", ctx.orgId)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase
      .from("document_types")
      .select("id, name")
      .eq("id", meta.documentTypeId)
      .eq("organization_id", ctx.orgId)
      .maybeSingle(),
  ]);

  if (!emp) {
    throw new ApiError(404, "EMPLOYEE_NOT_FOUND", "Employee not found");
  }
  if (!docType) {
    throw new ApiError(404, "DOCUMENT_TYPE_NOT_FOUND", "Document type not found");
  }

  // 4. Find existing document (replace / new version) or prepare new document
  let existingDoc: Database["public"]["Tables"]["employee_documents"]["Row"] | null =
    null;

  if (meta.documentId) {
    const { data } = await supabase
      .from("employee_documents")
      .select("*")
      .eq("id", meta.documentId)
      .eq("organization_id", ctx.orgId)
      .maybeSingle();
    existingDoc = data;
  } else {
    const { data } = await supabase
      .from("employee_documents")
      .select("*")
      .eq("organization_id", ctx.orgId)
      .eq("employee_id", meta.employeeId)
      .eq("document_type_id", meta.documentTypeId)
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    existingDoc = data;
  }

  const documentId = existingDoc?.id ?? crypto.randomUUID();
  let nextVersionNumber = 1;

  if (existingDoc) {
    const { data: latestVer } = await supabase
      .from("document_versions")
      .select("version_number")
      .eq("document_id", existingDoc.id)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();
    nextVersionNumber = (latestVer?.version_number ?? 0) + 1;
  }

  const safeName = sanitizeFileName(file.fileName);
  const storagePath = `${ctx.orgId}/${meta.employeeId}/${documentId}/v${nextVersionNumber}-${safeName}`;

  // 5. Upload to private Supabase Storage bucket
  const { error: uploadErr } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, file.buffer, {
      contentType: magicCheck.detectedMime,
      upsert: false,
    });

  if (uploadErr) {
    throw new ApiError(
      500,
      "STORAGE_UPLOAD_FAILED",
      `Failed to store document: ${uploadErr.message}`,
    );
  }

  try {
    // 6. Create or update employee_documents row
    if (!existingDoc) {
      const { error: insertDocErr } = await supabase
        .from("employee_documents")
        .insert({
          id: documentId,
          organization_id: ctx.orgId,
          employee_id: meta.employeeId,
          document_type_id: meta.documentTypeId,
          title: meta.title,
          status: "pending_review",
          expires_at: meta.expiresAt ?? null,
        });
      if (insertDocErr) {
        throw new ApiError(500, "DOCUMENT_CREATE_FAILED", insertDocErr.message);
      }
    }

    // 7. Insert immutable document_versions row
    const { data: versionRow, error: verErr } = await supabase
      .from("document_versions")
      .insert({
        organization_id: ctx.orgId,
        document_id: documentId,
        version_number: nextVersionNumber,
        file_name: safeName,
        storage_path: storagePath,
        mime_type: magicCheck.detectedMime,
        file_size_bytes: file.buffer.byteLength,
        uploaded_by: ctx.userId,
      })
      .select("*")
      .single();

    if (verErr || !versionRow) {
      throw new ApiError(
        500,
        "VERSION_CREATE_FAILED",
        verErr?.message ?? "Failed to record document version",
      );
    }

    // 8. Point employee_documents to new current_version_id and set status to pending_review
    const { data: updatedDoc, error: linkErr } = await supabase
      .from("employee_documents")
      .update({
        current_version_id: versionRow.id,
        title: meta.title || existingDoc?.title || docType.name,
        status: "pending_review",
        ...(meta.expiresAt !== undefined ? { expires_at: meta.expiresAt } : {}),
      })
      .eq("id", documentId)
      .eq("organization_id", ctx.orgId)
      .select("*")
      .single();

    if (linkErr || !updatedDoc) {
      throw new ApiError(
        500,
        "DOCUMENT_UPDATE_FAILED",
        linkErr?.message ?? "Failed to link document version",
      );
    }

    // 9. Update demo workspace storage counter
    if (demoWorkspaceRow) {
      const admin = createAdminClient();
      await admin
        .from("demo_workspaces")
        .update({
          storage_bytes_used:
            demoWorkspaceRow.storage_bytes_used + file.buffer.byteLength,
          last_active_at: new Date().toISOString(),
        })
        .eq("id", demoWorkspaceRow.id);
    }

    // 10. Recalculate onboarding summary + log audit trail
    const onboarding = await recalculateEmployeeOnboarding(
      supabase,
      ctx.orgId,
      meta.employeeId,
    );

    await supabase.from("activity_logs").insert({
      organization_id: ctx.orgId,
      actor_id: ctx.userId,
      actor_name: ctx.userName ?? ctx.userEmail ?? "User",
      action: existingDoc ? "document_version_uploaded" : "document_uploaded",
      entity_type: "document",
      entity_id: documentId,
      previous_values: existingDoc
        ? {
            status: existingDoc.status,
            current_version_id: existingDoc.current_version_id,
          }
        : null,
      updated_values: {
        title: updatedDoc.title,
        status: updatedDoc.status,
        version_number: versionRow.version_number,
        file_name: versionRow.file_name,
      },
      metadata: {
        employee_id: meta.employeeId,
        employee_name: emp.full_name,
        mime_type: magicCheck.detectedMime,
        file_size_bytes: file.buffer.byteLength,
      },
    });

    return {
      document: updatedDoc,
      version: versionRow,
      onboarding,
    };
  } catch (err) {
    // Clean up orphaned storage object if DB writes failed
    await supabase.storage.from(STORAGE_BUCKET).remove([storagePath]);
    throw err;
  }
}

export async function getDocumentSignedUrl(
  ctx: SessionContext,
  documentId: string,
  versionId?: string | null,
  client?: SupabaseClient<Database>,
) {
  const supabase = await getClient(client);

  const { data: doc, error: docErr } = await supabase
    .from("employee_documents")
    .select("id, current_version_id, title")
    .eq("id", documentId)
    .eq("organization_id", ctx.orgId)
    .maybeSingle();

  if (docErr) {
    throw new ApiError(500, "DOCUMENT_FETCH_FAILED", docErr.message);
  }
  if (!doc) {
    throw new ApiError(404, "NOT_FOUND", "Document not found");
  }

  const targetVersionId = versionId ?? doc.current_version_id;
  if (!targetVersionId) {
    throw new ApiError(
      404,
      "NO_VERSION",
      "This document does not have an uploaded file yet",
    );
  }

  const { data: version, error: verErr } = await supabase
    .from("document_versions")
    .select("id, version_number, file_name, storage_path, mime_type, file_size_bytes")
    .eq("id", targetVersionId)
    .eq("document_id", doc.id)
    .maybeSingle();

  if (verErr || !version) {
    throw new ApiError(404, "VERSION_NOT_FOUND", "Document version not found");
  }

  const { data: signed, error: signErr } = await supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(version.storage_path, SIGNED_URL_TTL_SECONDS);

  if (signErr || !signed?.signedUrl) {
    throw new ApiError(
      500,
      "SIGNED_URL_FAILED",
      signErr?.message ?? "Unable to generate signed download URL",
    );
  }

  return {
    signedUrl: signed.signedUrl,
    expiresIn: SIGNED_URL_TTL_SECONDS,
    versionId: version.id,
    versionNumber: version.version_number,
    fileName: version.file_name,
    mimeType: version.mime_type,
    fileSizeBytes: version.file_size_bytes,
  };
}

export async function updateDocument(
  ctx: SessionContext,
  documentId: string,
  input: DocumentUpdateInput,
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "approve_document")) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only Admin and HR Manager roles can edit or archive documents",
    );
  }

  const supabase = await getClient(client);

  const { data: existing, error: fetchErr } = await supabase
    .from("employee_documents")
    .select("*")
    .eq("id", documentId)
    .eq("organization_id", ctx.orgId)
    .maybeSingle();

  if (fetchErr) {
    throw new ApiError(500, "DOCUMENT_FETCH_FAILED", fetchErr.message);
  }
  if (!existing) {
    throw new ApiError(404, "NOT_FOUND", "Document not found");
  }

  const { data: dt } = await supabase
    .from("document_types")
    .select("default_expiry_warning_days")
    .eq("id", existing.document_type_id)
    .maybeSingle();

  const updatePayload: Database["public"]["Tables"]["employee_documents"]["Update"] =
    {};

  if (input.title !== undefined) {
    updatePayload.title = input.title;
  }
  if (input.expiresAt !== undefined) {
    updatePayload.expires_at = input.expiresAt;
    updatePayload.status = computeDocumentExpiryStatus(
      existing.status,
      input.expiresAt,
      dt?.default_expiry_warning_days ?? 30,
    );
  }
  if (input.archive !== undefined) {
    updatePayload.archived_at = input.archive ? new Date().toISOString() : null;
  }

  const { data: updated, error: updateErr } = await supabase
    .from("employee_documents")
    .update(updatePayload)
    .eq("id", documentId)
    .eq("organization_id", ctx.orgId)
    .select("*")
    .single();

  if (updateErr || !updated) {
    throw new ApiError(
      500,
      "DOCUMENT_UPDATE_FAILED",
      updateErr?.message ?? "Failed to update document",
    );
  }

  const onboarding = await recalculateEmployeeOnboarding(
    supabase,
    ctx.orgId,
    existing.employee_id,
  );

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action:
      input.archive === true
        ? "document_archived"
        : input.archive === false
          ? "document_restored"
          : "document_updated",
    entity_type: "document",
    entity_id: documentId,
    previous_values: {
      title: existing.title,
      expires_at: existing.expires_at,
      archived_at: existing.archived_at,
      status: existing.status,
    },
    updated_values: {
      title: updated.title,
      expires_at: updated.expires_at,
      archived_at: updated.archived_at,
      status: updated.status,
    },
  });

  return { document: updated, onboarding };
}

export async function approveDocument(
  ctx: SessionContext,
  documentId: string,
  input: DocumentApproveInput = {},
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "approve_document")) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only Admin and HR Manager roles can approve documents",
    );
  }

  const supabase = await getClient(client);

  const { data: existing, error: fetchErr } = await supabase
    .from("employee_documents")
    .select("*")
    .eq("id", documentId)
    .eq("organization_id", ctx.orgId)
    .is("archived_at", null)
    .maybeSingle();

  if (fetchErr) {
    throw new ApiError(500, "DOCUMENT_FETCH_FAILED", fetchErr.message);
  }
  if (!existing) {
    throw new ApiError(404, "NOT_FOUND", "Document not found");
  }

  const { data: dt } = await supabase
    .from("document_types")
    .select("default_expiry_warning_days")
    .eq("id", existing.document_type_id)
    .maybeSingle();

  const nextExpiresAt =
    input.expiresAt !== undefined ? input.expiresAt : existing.expires_at;
  const computedStatus = computeDocumentExpiryStatus(
    "approved",
    nextExpiresAt,
    dt?.default_expiry_warning_days ?? 30,
  );

  const { data: updated, error: updateErr } = await supabase
    .from("employee_documents")
    .update({
      status: computedStatus,
      expires_at: nextExpiresAt,
    })
    .eq("id", documentId)
    .eq("organization_id", ctx.orgId)
    .select("*")
    .single();

  if (updateErr || !updated) {
    throw new ApiError(
      500,
      "DOCUMENT_APPROVE_FAILED",
      updateErr?.message ?? "Failed to approve document",
    );
  }

  await supabase.from("document_reviews").insert({
    organization_id: ctx.orgId,
    document_id: documentId,
    version_id: existing.current_version_id,
    reviewer_id: ctx.userId,
    decision: "approved",
    reason: input.notes ?? null,
  });

  const onboarding = await recalculateEmployeeOnboarding(
    supabase,
    ctx.orgId,
    existing.employee_id,
  );

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: "document_approved",
    entity_type: "document",
    entity_id: documentId,
    previous_values: { status: existing.status },
    updated_values: { status: updated.status, expires_at: updated.expires_at },
    metadata: {
      employee_id: existing.employee_id,
      title: existing.title,
      notes: input.notes ?? null,
    },
  });

  return { document: updated, onboarding };
}

export async function rejectDocument(
  ctx: SessionContext,
  documentId: string,
  input: DocumentRejectInput,
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "reject_document")) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only Admin and HR Manager roles can reject documents",
    );
  }

  const supabase = await getClient(client);

  const { data: existing, error: fetchErr } = await supabase
    .from("employee_documents")
    .select("*")
    .eq("id", documentId)
    .eq("organization_id", ctx.orgId)
    .is("archived_at", null)
    .maybeSingle();

  if (fetchErr) {
    throw new ApiError(500, "DOCUMENT_FETCH_FAILED", fetchErr.message);
  }
  if (!existing) {
    throw new ApiError(404, "NOT_FOUND", "Document not found");
  }

  const { data: updated, error: updateErr } = await supabase
    .from("employee_documents")
    .update({ status: "rejected" })
    .eq("id", documentId)
    .eq("organization_id", ctx.orgId)
    .select("*")
    .single();

  if (updateErr || !updated) {
    throw new ApiError(
      500,
      "DOCUMENT_REJECT_FAILED",
      updateErr?.message ?? "Failed to reject document",
    );
  }

  await supabase.from("document_reviews").insert({
    organization_id: ctx.orgId,
    document_id: documentId,
    version_id: existing.current_version_id,
    reviewer_id: ctx.userId,
    decision: input.decision,
    reason: input.reason,
  });

  const onboarding = await recalculateEmployeeOnboarding(
    supabase,
    ctx.orgId,
    existing.employee_id,
  );

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action:
      input.decision === "replacement_requested"
        ? "document_replacement_requested"
        : "document_rejected",
    entity_type: "document",
    entity_id: documentId,
    previous_values: { status: existing.status },
    updated_values: { status: "rejected" },
    metadata: {
      employee_id: existing.employee_id,
      title: existing.title,
      reason: input.reason,
    },
  });

  return { document: updated, onboarding };
}

export async function listPositionRequirements(
  ctx: SessionContext,
  positionId?: string,
  client?: SupabaseClient<Database>,
) {
  const supabase = await getClient(client);

  let reqQuery = supabase
    .from("position_document_requirements")
    .select("*")
    .eq("organization_id", ctx.orgId);

  if (positionId) {
    reqQuery = reqQuery.eq("position_id", positionId);
  }

  const [{ data: requirements, error }, { data: positions }, { data: docTypes }] =
    await Promise.all([
      reqQuery,
      supabase
        .from("positions")
        .select("id, title, department_id")
        .eq("organization_id", ctx.orgId)
        .order("title", { ascending: true }),
      supabase
        .from("document_types")
        .select("id, name, category, is_mandatory_default, requires_expiration")
        .eq("organization_id", ctx.orgId)
        .order("name", { ascending: true }),
    ]);

  if (error) {
    throw new ApiError(500, "REQUIREMENTS_FETCH_FAILED", error.message);
  }

  return {
    requirements: requirements ?? [],
    positions: positions ?? [],
    documentTypes: docTypes ?? [],
  };
}

export async function upsertPositionRequirement(
  ctx: SessionContext,
  input: PositionRequirementUpsertInput,
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "manage_document_requirements")) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only Admin and HR Manager roles can manage document requirements",
    );
  }

  const supabase = await getClient(client);

  const { data, error } = await supabase
    .from("position_document_requirements")
    .upsert(
      {
        organization_id: ctx.orgId,
        position_id: input.positionId,
        document_type_id: input.documentTypeId,
        is_mandatory: input.isMandatory,
        requires_expiration: input.requiresExpiration,
      },
      { onConflict: "position_id,document_type_id" },
    )
    .select("*")
    .single();

  if (error || !data) {
    throw new ApiError(
      500,
      "REQUIREMENT_UPSERT_FAILED",
      error?.message ?? "Failed to save document requirement",
    );
  }

  await supabase.from("activity_logs").insert({
    organization_id: ctx.orgId,
    actor_id: ctx.userId,
    actor_name: ctx.userName ?? ctx.userEmail ?? "HR User",
    action: "position_requirement_saved",
    entity_type: "document_requirement",
    entity_id: data.id,
    updated_values: {
      position_id: data.position_id,
      document_type_id: data.document_type_id,
      is_mandatory: data.is_mandatory,
      requires_expiration: data.requires_expiration,
    },
  });

  return data;
}

export async function deletePositionRequirement(
  ctx: SessionContext,
  requirementId: string,
  client?: SupabaseClient<Database>,
) {
  if (!canPerformAction(ctx.role, "manage_document_requirements")) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only Admin and HR Manager roles can delete document requirements",
    );
  }

  const supabase = await getClient(client);

  const { error } = await supabase
    .from("position_document_requirements")
    .delete()
    .eq("id", requirementId)
    .eq("organization_id", ctx.orgId);

  if (error) {
    throw new ApiError(500, "REQUIREMENT_DELETE_FAILED", error.message);
  }

  return { ok: true };
}
