"use client";

import * as React from "react";
import { AlertCircle, Loader2 } from "lucide-react";

export interface PdfCanvasRendererProps {
  url: string;
  pageNumber: number;
  zoom: number;
  rotation: number;
  fitWidth: boolean;
  onNumPages?: (numPages: number) => void;
}

export default function PdfCanvasRenderer({
  url,
  pageNumber,
  zoom,
  rotation,
  fitWidth,
  onNumPages,
}: PdfCanvasRendererProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [fallbackToIframe, setFallbackToIframe] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel?: () => void } | null = null;
    let loadedDoc: { destroy?: () => Promise<void> } | null = null;

    async function renderPdf() {
      setLoading(true);
      setErrorMsg(null);
      setFallbackToIframe(false);

      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();

        const loadingTask = pdfjs.getDocument({ url });
        const pdf = await loadingTask.promise;
        loadedDoc = pdf;

        if (cancelled) return;
        onNumPages?.(pdf.numPages);

        const clampedPage = Math.max(1, Math.min(pageNumber, pdf.numPages));
        const page = await pdf.getPage(clampedPage);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1, rotation });
        let effectiveScale = zoom;

        if (fitWidth && containerRef.current) {
          const availableWidth = Math.max(
            240,
            containerRef.current.clientWidth - 32,
          );
          effectiveScale = (availableWidth / baseViewport.width) * zoom;
        }

        const viewport = page.getViewport({
          scale: Math.max(0.4, Math.min(3.5, effectiveScale)),
          rotation,
        });

        const canvas = canvasRef.current;
        if (!canvas) return;
        const context = canvas.getContext("2d");
        if (!context) return;

        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        context.setTransform(dpr, 0, 0, dpr, 0, 0);

        const task = page.render({
          canvas,
          canvasContext: context,
          viewport,
        });
        renderTask = task;
        await task.promise;

        if (!cancelled) {
          setLoading(false);
        }
      } catch (err) {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : "Unable to render PDF";
        // If worker or CORS fails, fall back cleanly to native browser PDF iframe
        if (
          message.toLowerCase().includes("worker") ||
          message.toLowerCase().includes("fetch") ||
          message.toLowerCase().includes("network")
        ) {
          setFallbackToIframe(true);
          setLoading(false);
        } else {
          setErrorMsg(message);
          setLoading(false);
        }
      }
    }

    void renderPdf();

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel?.();
      } catch {
        // ignore cancel errors
      }
      if (loadedDoc?.destroy) {
        void loadedDoc.destroy();
      }
    };
  }, [url, pageNumber, zoom, rotation, fitWidth, onNumPages]);

  if (fallbackToIframe) {
    return (
      <div className="h-full w-full min-h-[420px] bg-subtle">
        <iframe
          src={url}
          title="PDF document preview"
          className="h-full w-full min-h-[420px] border-0"
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative flex h-full w-full items-start justify-center overflow-auto bg-subtle p-4"
    >
      {loading ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-subtle/80">
          <div className="flex items-center gap-2 rounded-[6px] border border-border bg-surface px-3 py-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Rendering PDF...
          </div>
        </div>
      ) : null}

      {errorMsg ? (
        <div className="my-auto flex max-w-md flex-col items-center gap-2 rounded-[8px] border border-border bg-surface p-6 text-center">
          <AlertCircle className="h-5 w-5 text-error" />
          <p className="text-sm font-medium text-foreground">
            PDF preview unavailable
          </p>
          <p className="text-xs text-muted-foreground">{errorMsg}</p>
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          className="block rounded-[4px] border border-border bg-white"
        />
      )}
    </div>
  );
}
