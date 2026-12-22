import { describe, expect, it } from "vitest";
import {
  MAX_UPLOAD_BYTES,
  validateUploadMagicBytes,
} from "@/lib/utils/file-magic";

describe("validateUploadMagicBytes", () => {
  it("exports a 5 MiB MAX_UPLOAD_BYTES constant", () => {
    expect(MAX_UPLOAD_BYTES).toBe(5 * 1024 * 1024);
  });

  it("accepts a valid PDF signature matching application/pdf", () => {
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    expect(validateUploadMagicBytes(pdfBytes, "application/pdf")).toEqual({
      ok: true,
      detectedMime: "application/pdf",
    });
  });

  it("accepts a valid PNG signature matching image/png", () => {
    const pngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
    ]);
    expect(validateUploadMagicBytes(pngBytes, "image/png")).toEqual({
      ok: true,
      detectedMime: "image/png",
    });
  });

  it("accepts a valid JPEG signature matching image/jpeg", () => {
    const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    expect(validateUploadMagicBytes(jpegBytes, "image/jpeg")).toEqual({
      ok: true,
      detectedMime: "image/jpeg",
    });
  });

  it("rejects empty files", () => {
    const result = validateUploadMagicBytes(new Uint8Array([]), "application/pdf");
    expect(result.ok).toBe(false);
  });

  it("rejects files exceeding maxBytes", () => {
    const oversized = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]);
    const result = validateUploadMagicBytes(oversized, "application/pdf", 4);
    expect(result.ok).toBe(false);
  });

  it("rejects mismatched declared MIME type vs detected magic bytes", () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const result = validateUploadMagicBytes(pngBytes, "application/pdf");
    expect(result.ok).toBe(false);
  });

  it("rejects unsupported file signatures such as HTML or plain text", () => {
    const htmlBytes = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    const result = validateUploadMagicBytes(htmlBytes, "application/pdf");
    expect(result.ok).toBe(false);
  });
});
