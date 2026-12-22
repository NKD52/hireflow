"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Archive,
  Check,
  Download,
  Eye,
  FilePlus,
  Pencil,
  RefreshCw,
  Search,
} from "lucide-react";
import { AvatarSquare } from "@/components/shared/avatar-square";
import {
  StatusIndicator,
  type StatusTone,
} from "@/components/shared/status-indicator";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DocumentUploadDropzone } from "@/features/documents/document-upload-dropzone";
import { DocumentViewerModal } from "@/features/documents/document-viewer-modal";
import type { DocumentStatus, OrgRole } from "@/types/domain";
import type {
  DocumentListItem,
  DocumentListResponse,
} from "@/services/document.service";

interface DocumentsViewProps {
  initialData: DocumentListResponse;
  role: OrgRole;
  currentEmployeeId: string | null;
}

function statusTone(status: DocumentStatus): StatusTone {
  if (status === "approved") return "success";
  if (
    status === "pending_review" ||
    status === "uploaded" ||
    status === "expiring_soon"
  ) {
    return "warning";
  }
  if (status === "rejected" || status === "expired") return "error";
  return "neutral";
}

function statusLabel(status: DocumentStatus): string {
  switch (status) {
    case "missing":
      return "Missing";
    case "uploaded":
      return "Uploaded";
    case "pending_review":
      return "Pending review";
    case "approved":
      return "Approved";
    case "rejected":
      return "Rejected";
    case "expiring_soon":
      return "Expiring soon";
    case "expired":
      return "Expired";
  }
}

export function DocumentsView({
  initialData,
  role,
  currentEmployeeId,
}: DocumentsViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [data, setData] = React.useState<DocumentListResponse>(initialData);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");
  const [employeeFilter, setEmployeeFilter] = React.useState<string>("all");
  const [expiryFilter, setExpiryFilter] = React.useState<string>("all");

  const [previewDocId, setPreviewDocId] = React.useState<string | null>(
    searchParams.get("preview"),
  );
  const [uploadOpen, setUploadOpen] = React.useState<boolean>(
    searchParams.get("action") === "upload",
  );
  const [replaceTarget, setReplaceTarget] = React.useState<{
    id: string;
    employeeId: string;
    documentTypeId: string;
    title: string;
  } | null>(null);
  const [renameTarget, setRenameTarget] = React.useState<DocumentListItem | null>(
    null,
  );
  const [renameValue, setRenameValue] = React.useState("");
  const [archiveTarget, setArchiveTarget] =
    React.useState<DocumentListItem | null>(null);

  const canReview = role === "admin" || role === "hr_manager";

  const fetchDocuments = React.useCallback(async () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (categoryFilter !== "all") params.set("category", categoryFilter);
    if (employeeFilter !== "all") params.set("employeeId", employeeFilter);
    if (expiryFilter !== "all") params.set("expiry", expiryFilter);

    const res = await fetch(`/api/documents?${params.toString()}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const fresh = (await res.json()) as DocumentListResponse;
      setData(fresh);
    }
  }, [search, statusFilter, categoryFilter, employeeFilter, expiryFilter]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void fetchDocuments();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchDocuments]);

  function openPreview(docId: string | null) {
    setPreviewDocId(docId);
    const params = new URLSearchParams(searchParams.toString());
    if (docId) {
      params.set("preview", docId);
    } else {
      params.delete("preview");
    }
    const qs = params.toString();
    router.replace(qs ? `/documents?${qs}` : "/documents", { scroll: false });
  }

  async function handleDownload(doc: DocumentListItem) {
    try {
      const res = await fetch(`/api/documents/${doc.id}/signed-url`);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.signedUrl) {
        throw new Error(body?.error?.message ?? "No file available to download");
      }
      window.open(body.signedUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Download failed");
    }
  }

  async function handleQuickApprove(doc: DocumentListItem) {
    try {
      const res = await fetch(`/api/documents/${doc.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Approval failed");
      }
      toast.success(`Approved ${doc.title}`);
      await fetchDocuments();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Approval failed");
    }
  }

  async function handleRenameSubmit() {
    if (!renameTarget || !renameValue.trim()) return;
    try {
      const res = await fetch(`/api/documents/${renameTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: renameValue.trim() }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Rename failed");
      }
      toast.success("Document renamed");
      setRenameTarget(null);
      await fetchDocuments();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Rename failed");
    }
  }

  async function handleArchiveConfirm() {
    if (!archiveTarget) return;
    try {
      const res = await fetch(`/api/documents/${archiveTarget.id}`, {
        method: "DELETE",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Archive failed");
      }
      toast.success("Document archived");
      setArchiveTarget(null);
      await fetchDocuments();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Archive failed");
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Documents & Verification
          </h1>
          <p className="text-sm text-muted-foreground">
            Review employee compliance files in split-screen mode with full
            version history.
          </p>
        </div>

        <Button
          size="sm"
          onClick={() => {
            setReplaceTarget(null);
            setUploadOpen(true);
          }}
        >
          <FilePlus className="mr-1.5 h-4 w-4" />
          Upload Document
        </Button>
      </div>

      {/* Summary metric strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-[8px] border border-border bg-surface p-3.5">
          <p className="text-xs text-muted-foreground">Total Documents</p>
          <p className="mt-1 font-mono-tabular text-xl font-semibold text-foreground">
            {data.counts.all}
          </p>
        </div>
        <div className="rounded-[8px] border border-border bg-surface p-3.5">
          <p className="text-xs text-muted-foreground">Pending Review</p>
          <p className="mt-1 font-mono-tabular text-xl font-semibold text-warning">
            {data.counts.pendingReview}
          </p>
        </div>
        <div className="rounded-[8px] border border-border bg-surface p-3.5">
          <p className="text-xs text-muted-foreground">Approved</p>
          <p className="mt-1 font-mono-tabular text-xl font-semibold text-success">
            {data.counts.approved}
          </p>
        </div>
        <div className="rounded-[8px] border border-border bg-surface p-3.5">
          <p className="text-xs text-muted-foreground">Expiring / Expired</p>
          <p className="mt-1 font-mono-tabular text-xl font-semibold text-error">
            {data.counts.expiringOrExpired}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-2.5 rounded-[8px] border border-border bg-surface p-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, employee, file..."
            className="pl-8"
          />
        </div>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="flex h-9 w-full rounded-[6px] border border-border bg-surface px-3 text-sm text-foreground"
        >
          <option value="all">All statuses</option>
          <option value="pending_review">Pending review</option>
          <option value="uploaded">Uploaded</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="expiring_soon">Expiring soon</option>
          <option value="expired">Expired</option>
        </select>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="flex h-9 w-full rounded-[6px] border border-border bg-surface px-3 text-sm text-foreground"
        >
          <option value="all">All categories</option>
          {data.filters.categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by employee"
          value={employeeFilter}
          onChange={(e) => setEmployeeFilter(e.target.value)}
          className="flex h-9 w-full rounded-[6px] border border-border bg-surface px-3 text-sm text-foreground"
        >
          <option value="all">All employees</option>
          {data.filters.employees.map((emp) => (
            <option key={emp.id} value={emp.id}>
              {emp.fullName} ({emp.employeeCode})
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by expiration"
          value={expiryFilter}
          onChange={(e) => setExpiryFilter(e.target.value)}
          className="flex h-9 w-full rounded-[6px] border border-border bg-surface px-3 text-sm text-foreground"
        >
          <option value="all">Any expiration</option>
          <option value="expiring_soon">Expiring soon</option>
          <option value="expired">Expired</option>
          <option value="has_expiry">Has expiry date</option>
        </select>
      </div>

      {/* Document table */}
      {data.items.length === 0 ? (
        <EmptyState
          title="No documents found"
          description="Adjust your filters or upload a new compliance document."
          action={
            <Button
              size="sm"
              onClick={() => {
                setReplaceTarget(null);
                setUploadOpen(true);
              }}
            >
              Upload Document
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-[8px] border border-border bg-surface">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Document</TableHead>
                <TableHead>Employee</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Version</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((doc) => (
                <TableRow key={doc.id}>
                  <TableCell>
                    <button
                      type="button"
                      onClick={() => openPreview(doc.id)}
                      className="text-left hover:underline"
                    >
                      <p className="font-medium text-foreground">{doc.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {doc.fileName ?? doc.documentTypeName}
                      </p>
                    </button>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <AvatarSquare name={doc.employeeName} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {doc.employeeName}
                        </p>
                        <p className="font-mono-tabular text-xs text-muted-foreground">
                          {doc.employeeCode}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {doc.category}
                  </TableCell>
                  <TableCell>
                    <StatusIndicator
                      tone={statusTone(doc.status)}
                      label={statusLabel(doc.status)}
                      variant="tag"
                    />
                  </TableCell>
                  <TableCell className="font-mono-tabular text-xs text-muted-foreground">
                    {doc.versionNumber > 0 ? `v${doc.versionNumber}` : "—"}
                  </TableCell>
                  <TableCell className="font-mono-tabular text-xs text-muted-foreground">
                    {doc.expiresAt ?? "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0"
                        title="Open Split-Screen Viewer"
                        aria-label={`Preview ${doc.title}`}
                        onClick={() => openPreview(doc.id)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>

                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0"
                        title="Download signed copy"
                        aria-label={`Download ${doc.title}`}
                        onClick={() => handleDownload(doc)}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </Button>

                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0"
                        title="Upload new version"
                        aria-label={`Replace ${doc.title}`}
                        onClick={() => {
                          setReplaceTarget({
                            id: doc.id,
                            employeeId: doc.employeeId,
                            documentTypeId: doc.documentTypeId,
                            title: doc.title,
                          });
                          setUploadOpen(true);
                        }}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </Button>

                      {canReview && doc.status !== "approved" ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 w-7 p-0 text-success"
                          title="Approve document"
                          aria-label={`Approve ${doc.title}`}
                          onClick={() => handleQuickApprove(doc)}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}

                      {canReview ? (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0"
                            title="Rename"
                            aria-label={`Rename ${doc.title}`}
                            onClick={() => {
                              setRenameTarget(doc);
                              setRenameValue(doc.title);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0 text-muted-foreground hover:text-error"
                            title="Archive"
                            aria-label={`Archive ${doc.title}`}
                            onClick={() => setArchiveTarget(doc)}
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Upload / Replace Dropzone */}
      <DocumentUploadDropzone
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        employees={data.filters.employees}
        documentTypes={data.filters.documentTypes}
        defaultEmployeeId={currentEmployeeId ?? undefined}
        replaceDocument={replaceTarget}
        onUploaded={fetchDocuments}
      />

      {/* Split-Screen Document Viewer */}
      <DocumentViewerModal
        documentId={previewDocId}
        role={role}
        onClose={() => openPreview(null)}
        onSelectDocument={(id) => openPreview(id)}
        onMutated={fetchDocuments}
      />

      {/* Rename Dialog */}
      <Dialog
        open={Boolean(renameTarget)}
        onOpenChange={(open) => {
          if (!open) setRenameTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename Document</DialogTitle>
            <DialogDescription>
              Update the display title for this employee document.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5 py-2">
            <Label htmlFor="rename-doc-title">Title</Label>
            <Input
              id="rename-doc-title"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button
              disabled={!renameValue.trim()}
              onClick={handleRenameSubmit}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Archive Confirm */}
      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open) setArchiveTarget(null);
        }}
        title="Archive document?"
        description={`"${archiveTarget?.title ?? ""}" will be hidden from active compliance lists and onboarding progress will be recalculated.`}
        confirmLabel="Archive"
        onConfirm={handleArchiveConfirm}
      />
    </div>
  );
}
