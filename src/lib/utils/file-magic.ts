export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export type AllowedMimeType = "application/pdf" | "image/png" | "image/jpeg";

const ALLOWED_MIMES: ReadonlySet<string> = new Set<AllowedMimeType>([
  "application/pdf",
  "image/png",
  "image/jpeg",
]);

function matchesPrefix(buffer: Uint8Array, signature: readonly number[]): boolean {
  if (buffer.byteLength < signature.length) {
    return false;
  }
  for (let i = 0; i < signature.length; i += 1) {
    if (buffer[i] !== signature[i]) {
      return false;
    }
  }
  return true;
}

function detectMimeFromMagicBytes(buffer: Uint8Array): AllowedMimeType | null {
  // %PDF-
  if (matchesPrefix(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return "application/pdf";
  }
  // PNG 8-byte signature
  if (matchesPrefix(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "image/png";
  }
  // JPEG SOI + marker prefix
  if (matchesPrefix(buffer, [0xff, 0xd8, 0xff])) {
    return "image/jpeg";
  }
  return null;
}

export function validateUploadMagicBytes(
  buffer: Uint8Array,
  declaredMime: string,
  maxBytes: number = MAX_UPLOAD_BYTES
): { ok: true; detectedMime: AllowedMimeType } | { ok: false; error: string } {
  if (buffer.byteLength === 0) {
    return { ok: false, error: "File is empty." };
  }

  if (buffer.byteLength > maxBytes) {
    return {
      ok: false,
      error: `File exceeds maximum allowed size of ${maxBytes} bytes.`,
    };
  }

  const normalizedDeclared = declaredMime.trim().toLowerCase();
  if (!ALLOWED_MIMES.has(normalizedDeclared)) {
    return {
      ok: false,
      error: `Unsupported declared MIME type: ${declaredMime}.`,
    };
  }

  const detectedMime = detectMimeFromMagicBytes(buffer);
  if (!detectedMime) {
    return {
      ok: false,
      error: "File signature does not match an allowed PDF, PNG, or JPEG format.",
    };
  }

  if (detectedMime !== normalizedDeclared) {
    return {
      ok: false,
      error: `Declared MIME type (${declaredMime}) does not match detected content (${detectedMime}).`,
    };
  }

  return { ok: true, detectedMime };
}
