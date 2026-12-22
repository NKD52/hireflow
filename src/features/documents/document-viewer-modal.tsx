"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Maximize2,
  Minimize2,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { VerificationChecklistPanel } from "@/features/documents/verification-checklist-panel";
import { cn } from "@/lib/utils/cn";
import type { OrgRole } from "@/types/domain";
import type { DocumentDetailResponse } from "@/services/document.service";

const PdfCanvasRenderer = dynamic(
  () => import("@/features/documents/pdf-canvas-renderer"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-subtle p-6">
        <Skeleton className="h-64 w-full max-w-md" />
      </div>
    ),
  },
);

interface DocumentViewerModalProps {
  documentId: string | null;
  role: OrgRole;
  onClose: () => void;
  onSelectDocument: (documentId: string) => void;
  onMutated: () => void;
}

interface SignedUrlPayload {
  signedUrl: string;
  expiresIn: number;
  versionId: string;
  versionNumber: number;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
}

export function DocumentViewerModal({
  documentId,
  role,
  onClose,
  onSelectDocument,
  onMutated,
}: DocumentViewerModalProps) {
  const [detail, setDetail] = React.useState<DocumentDetailResponse | null>(
    null,
  );
  const [selectedVersionId, setSelectedVersionId] = React.useState<
    string | null
  >(null);
  const [signedData, setSignedData] = React.useState<SignedUrlPayload | null>(
    null,
  );
  const [loading, setLoading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  // Viewer transform controls
  const [zoom, setZoom] = React.useState(1);
  const [fitWidth, setFitWidth] = React.useState(true);
  const [rotation, setRotation] = React.useState(0);
  const [pageNumber, setPageNumber] = React.useState(1);
  const [numPages, setNumPages] = React.useState(1);
  const [isFullscreen, setIsFullscreen] = React.useState(false);

  const loadDocument = React.useCallback(async (id: string) => {
    setLoading(true);
    setSignedData(null);
    setSelectedVersionId(null);
    setPageNumber(1);
    setNumPages(1);
    setRotation(0);
    setZoom(1);
    setFitWidth(true);

    try {
      const res = await fetch(`/api/documents/${id}`, { cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? "Failed to load document");
      }
      const data = (await res.json()) as DocumentDetailResponse;
      setDetail(data);
      const initialVerId =
        data.document.currentVersionId ?? data.versions[0]?.id ?? null;
      setSelectedVersionId(initialVerId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load document");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSignedUrl = React.useCallback(
    async (id: string, versionId: string | null) => {
      try {
        const qs = versionId
          ? `?versionId=${encodeURIComponent(versionId)}`
          : "";
        const res = await fetch(`/api/documents/${id}/signed-url${qs}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          setSignedData(null);
          return;
        }
        const payload = (await res.json()) as SignedUrlPayload;
        setSignedData(payload);
      } catch {
        setSignedData(null);
      }
    },
    [],
  );

  React.useEffect(() => {
    if (documentId) {
      void loadDocument(documentId);
    } else {
      setDetail(null);
      setSignedData(null);
    }
  }, [documentId, loadDocument]);

  React.useEffect(() => {
    if (documentId && selectedVersionId) {
      void loadSignedUrl(documentId, selectedVersionId);
    }
  }, [documentId, selectedVersionId, loadSignedUrl]);

  // Keyboard shortcuts: +, -, 0 (fit), r (rotate), f (fullscreen), Esc (close)
  React.useEffect(() => {
    if (!documentId) return;

    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (isTyping) return;

      if (e.key === "Escape") {
        e.preventDefault();
        if (isFullscreen) {
          setIsFullscreen(false);
        } else {
          onClose();
        }
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        setFitWidth(false);
        setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))));
      } else if (e.key === "-") {
        e.preventDefault();
        setFitWidth(false);
        setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))));
      } else if (e.key === "0") {
        e.preventDefault();
        setFitWidth(true);
        setZoom(1);
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        setRotation((r) => (r + 90) % 360);
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        setIsFullscreen((v) => !v);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [documentId, isFullscreen, onClose]);

  if (!documentId) return null;

  async function handleApprove() {
    if (!detail) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/documents/${detail.document.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Approval failed");
      }
      toast.success("Document approved and onboarding summary recalculated");
      await loadDocument(detail.document.id);
      onMutated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Approval failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleReject(
    decision: "rejected" | "replacement_requested",
    reason: string,
  ) {
    if (!detail) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/documents/${detail.document.id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reason }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Action failed");
      }
      toast.success(
        decision === "replacement_requested"
          ? "Replacement requested"
          : "Document rejected",
      );
      await loadDocument(detail.document.id);
      onMutated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  const isPdf = signedData?.mimeType === "application/pdf";
  const isImage =
    signedData?.mimeType === "image/png" ||
    signedData?.mimeType === "image/jpeg";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Document verification viewer"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-0 sm:p-4"
    >
      <div
        className={cn(
          "flex flex-col overflow-hidden border border-border bg-surface",
          isFullscreen
            ? "h-screen w-screen rounded-none"
            : "h-screen w-screen sm:h-[90vh] sm:max-w-[1380px] sm:rounded-[10px]",
        )}
      >
        {/* Top viewer toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                {detail?.document.title ?? "Loading document..."}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {signedData
                  ? `${signedData.fileName} · v${signedData.versionNumber}`
                  : detail?.document.documentTypeName ?? ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {isPdf && numPages > 1 ? (
              <div className="flex items-center gap-1 rounded-[6px] border border-border bg-subtle px-1 py-0.5">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 w-6 p-0"
                  disabled={pageNumber <= 1}
                  onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <span className="px-1.5 font-mono-tabular text-xs text-foreground">
                  {pageNumber}/{numPages}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 w-6 p-0"
                  disabled={pageNumber >= numPages}
                  onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
                  aria-label="Next page"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : null}

            <div className="flex items-center gap-1 rounded-[6px] border border-border bg-subtle px-1 py-0.5">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-6 w-6 p-0"
                onClick={() => {
                  setFitWidth(false);
                  setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))));
                }}
                title="Zoom out (-)"
                aria-label="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </Button>
              <span className="min-w-[44px] text-center font-mono-tabular text-xs text-foreground">
                {Math.round(zoom * 100)}%
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-6 w-6 p-0"
                onClick={() => {
                  setFitWidth(false);
                  setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))));
                }}
                title="Zoom in (+)"
                aria-label="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant={fitWidth ? "default" : "ghost"}
                className="h-6 px-2 text-[11px]"
                onClick={() => {
                  setFitWidth(true);
                  setZoom(1);
                }}
                title="Fit to width (0)"
              >
                Fit
              </Button>
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              title="Rotate 90° (r)"
              aria-label="Rotate 90 degrees"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              onClick={() => setIsFullscreen((v) => !v)}
              title="Toggle fullscreen (f)"
              aria-label="Toggle fullscreen"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </Button>

            {signedData ? (
              <a
                href={signedData.signedUrl}
                download={signedData.fileName}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-border bg-surface px-2.5 text-xs font-medium text-foreground hover:bg-subtle"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Download</span>
              </a>
            ) : null}

            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 w-7 p-0"
              onClick={onClose}
              aria-label="Close viewer"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Split-screen body: stacks cleanly on mobile, side-by-side on lg+ */}
        <div className="grid flex-1 min-h-0 grid-cols-1 overflow-y-auto lg:grid-cols-[1fr_380px] lg:overflow-hidden">
          {/* Left: Document Preview Canvas */}
          <div className="min-h-[380px] lg:min-h-0 lg:h-full overflow-hidden bg-subtle">
            {loading ? (
              <div className="flex h-full items-center justify-center p-8">
                <Skeleton className="h-72 w-full max-w-lg" />
              </div>
            ) : !signedData ? (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                <FileText className="mb-2 h-8 w-8 text-muted-foreground" />
                <p className="text-sm font-medium text-foreground">
                  No file preview available
                </p>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                  This record does not have an accessible file object yet. Upload
                  a new PDF, PNG, or JPG version to preview and review it here.
                </p>
              </div>
            ) : isPdf ? (
              <PdfCanvasRenderer
                url={signedData.signedUrl}
                pageNumber={pageNumber}
                zoom={zoom}
                rotation={rotation}
                fitWidth={fitWidth}
                onNumPages={setNumPages}
              />
            ) : isImage ? (
              <div className="flex h-full w-full items-center justify-center overflow-auto p-6">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={signedData.signedUrl}
                  alt={detail?.document.title ?? "Uploaded document"}
                  style={{
                    transform: `scale(${zoom}) rotate(${rotation}deg)`,
                    transformOrigin: "center center",
                  }}
                  className={cn(
                    "rounded-[4px] border border-border bg-white transition-transform",
                    fitWidth ? "max-w-full h-auto" : "max-w-none",
                  )}
                />
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                <p className="text-sm font-medium text-foreground">
                  Unsupported preview type ({signedData.mimeType})
                </p>
              </div>
            )}
          </div>

          {/* Right: Verification Checklist & Review Panel */}
          <div className="lg:h-full lg:overflow-hidden">
            {detail ? (
              <VerificationChecklistPanel
                detail={detail}
                role={role}
                selectedVersionId={selectedVersionId}
                onSelectVersion={(verId) => {
                  setSelectedVersionId(verId);
                  setPageNumber(1);
                }}
                onSelectSiblingDocument={(siblingId) =>
                  onSelectDocument(siblingId)
                }
                onApprove={handleApprove}
                onReject={handleReject}
                busy={busy}
              />
            ) : (
              <div className="space-y-3 p-4">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-36 w-full" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
