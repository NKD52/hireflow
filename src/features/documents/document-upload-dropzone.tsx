"use client";

import * as React from "react";
import { toast } from "sonner";
import { AlertTriangle, FileUp, Trash2, Upload } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils/cn";

interface DocumentUploadDropzoneProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: Array<{ id: string; fullName: string; employeeCode: string }>;
  documentTypes: Array<{
    id: string;
    name: string;
    category: string;
    requiresExpiration: boolean;
  }>;
  defaultEmployeeId?: string;
  replaceDocument?: {
    id: string;
    employeeId: string;
    documentTypeId: string;
    title: string;
  } | null;
  onUploaded: () => void;
}

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["application/pdf", "image/png", "image/jpeg"]);

export function DocumentUploadDropzone({
  open,
  onOpenChange,
  employees,
  documentTypes,
  defaultEmployeeId,
  replaceDocument = null,
  onUploaded,
}: DocumentUploadDropzoneProps) {
  const [employeeId, setEmployeeId] = React.useState(
    replaceDocument?.employeeId ?? defaultEmployeeId ?? employees[0]?.id ?? "",
  );
  const [documentTypeId, setDocumentTypeId] = React.useState(
    replaceDocument?.documentTypeId ?? documentTypes[0]?.id ?? "",
  );
  const [title, setTitle] = React.useState(replaceDocument?.title ?? "");
  const [expiresAt, setExpiresAt] = React.useState("");
  const [files, setFiles] = React.useState<File[]>([]);
  const [dragging, setDragging] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);

  React.useEffect(() => {
    if (replaceDocument) {
      setEmployeeId(replaceDocument.employeeId);
      setDocumentTypeId(replaceDocument.documentTypeId);
      setTitle(replaceDocument.title);
    } else if (defaultEmployeeId) {
      setEmployeeId(defaultEmployeeId);
    }
  }, [replaceDocument, defaultEmployeeId]);

  const selectedDocType = documentTypes.find((dt) => dt.id === documentTypeId);

  function addCandidateFiles(fileList: FileList | null) {
    if (!fileList) return;
    const accepted: File[] = [];
    for (const file of Array.from(fileList)) {
      if (!ALLOWED_TYPES.has(file.type)) {
        toast.error(`${file.name}: only PDF, PNG, and JPG files are allowed.`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        toast.error(`${file.name}: exceeds the 5 MB file size limit.`);
        continue;
      }
      accepted.push(file);
    }
    if (replaceDocument) {
      setFiles(accepted.slice(0, 1));
    } else {
      setFiles((prev) => [...prev, ...accepted]);
    }
  }

  async function handleSubmit() {
    if (!employeeId || !documentTypeId) {
      toast.error("Select both an employee and a document type.");
      return;
    }
    if (files.length === 0) {
      toast.error("Add at least one PDF, PNG, or JPG file to upload.");
      return;
    }

    setUploading(true);
    let successCount = 0;

    try {
      for (const file of files) {
        const fd = new FormData();
        fd.set("file", file);
        fd.set("employeeId", employeeId);
        fd.set("documentTypeId", documentTypeId);
        fd.set(
          "title",
          files.length === 1 && title.trim().length > 0
            ? title.trim()
            : selectedDocType?.name ?? file.name,
        );
        if (expiresAt.trim()) {
          fd.set("expiresAt", expiresAt.trim());
        }
        if (replaceDocument?.id) {
          fd.set("documentId", replaceDocument.id);
        }

        const res = await fetch("/api/documents", {
          method: "POST",
          body: fd,
        });
        const body = await res.json().catch(() => null);
        if (!res.ok) {
          toast.error(
            `${file.name}: ${body?.error?.message ?? "Upload rejected"}`,
          );
          continue;
        }
        successCount += 1;
      }

      if (successCount > 0) {
        toast.success(
          replaceDocument
            ? "New document version uploaded"
            : `Uploaded ${successCount} document${successCount > 1 ? "s" : ""} for review`,
        );
        setFiles([]);
        setTitle("");
        setExpiresAt("");
        onUploaded();
        onOpenChange(false);
      }
    } finally {
      setUploading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={uploading ? undefined : onOpenChange}>
      <DialogContent className="sm:max-w-[540px]">
        <DialogHeader>
          <DialogTitle>
            {replaceDocument
              ? `Upload New Version — ${replaceDocument.title}`
              : "Upload Employee Documents"}
          </DialogTitle>
          <DialogDescription>
            Accepted formats: PDF, PNG, JPG/JPEG up to 5 MB per file. Files are
            verified server-side using magic-byte inspection.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          <div className="flex items-start gap-2 rounded-[6px] border border-border bg-subtle p-3 text-xs text-muted-foreground">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <p>
              <strong className="font-medium text-foreground">
                Fictional demo workspace:
              </strong>{" "}
              do not upload real government IDs, passports, or sensitive
              personal documents. Use sample PDFs or images only.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="upload-employee">Employee</Label>
              <select
                id="upload-employee"
                value={employeeId}
                disabled={Boolean(replaceDocument) || employees.length <= 1}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="flex h-9 w-full rounded-[6px] border border-border bg-surface px-3 text-sm text-foreground disabled:opacity-60"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} ({e.employeeCode})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="upload-doc-type">Document Type</Label>
              <select
                id="upload-doc-type"
                value={documentTypeId}
                disabled={Boolean(replaceDocument)}
                onChange={(e) => setDocumentTypeId(e.target.value)}
                className="flex h-9 w-full rounded-[6px] border border-border bg-surface px-3 text-sm text-foreground disabled:opacity-60"
              >
                {documentTypes.map((dt) => (
                  <option key={dt.id} value={dt.id}>
                    {dt.name} ({dt.category})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="upload-title">Display Title (optional)</Label>
              <Input
                id="upload-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={selectedDocType?.name ?? "Document title"}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="upload-expiry">
                Expiration Date{" "}
                {selectedDocType?.requiresExpiration ? "(recommended)" : "(optional)"}
              </Label>
              <Input
                id="upload-expiry"
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
              />
            </div>
          </div>

          {/* Drag-and-drop zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              addCandidateFiles(e.dataTransfer.files);
            }}
            className={cn(
              "flex flex-col items-center justify-center rounded-[8px] border border-dashed p-6 text-center transition-colors",
              dragging
                ? "border-accent bg-subtle"
                : "border-border bg-subtle/50",
            )}
          >
            <FileUp className="mb-2 h-6 w-6 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">
              Drag & drop files here, or browse
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              PDF, PNG, JPG up to 5 MB each
            </p>
            <label className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:bg-subtle">
              <Upload className="h-3.5 w-3.5" />
              Select file{replaceDocument ? "" : "s"}
              <input
                type="file"
                multiple={!replaceDocument}
                accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                className="sr-only"
                onChange={(e) => {
                  addCandidateFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
          </div>

          {files.length > 0 ? (
            <div className="space-y-1.5">
              {files.map((file, idx) => (
                <div
                  key={`${file.name}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-[6px] border border-border bg-surface px-3 py-2 text-xs"
                >
                  <span className="truncate font-medium text-foreground">
                    {file.name}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono-tabular text-muted-foreground">
                      {(file.size / 1024).toFixed(1)} KB
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-muted-foreground hover:text-error"
                      aria-label={`Remove ${file.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            disabled={uploading}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            disabled={uploading || files.length === 0}
            onClick={handleSubmit}
          >
            {uploading
              ? "Uploading..."
              : replaceDocument
                ? "Upload New Version"
                : `Upload ${files.length > 0 ? `(${files.length})` : ""}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
