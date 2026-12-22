import { describe, expect, it } from "vitest";
import {
  computeDocumentExpiryStatus,
  isDocumentCompliant,
} from "@/lib/domain/document-expiry";

describe("computeDocumentExpiryStatus", () => {
  const now = new Date("2026-12-22T12:00:00Z");

  it("marks approved documents as expired when expiresAt is in the past (-1 day)", () => {
    expect(computeDocumentExpiryStatus("approved", "2026-12-21", 30, now)).toBe("expired");
  });

  it("marks approved documents as expiring_soon at 0 days (today) and 30 days (warning threshold)", () => {
    expect(computeDocumentExpiryStatus("approved", "2026-12-22", 30, now)).toBe("expiring_soon");
    expect(computeDocumentExpiryStatus("approved", "2027-01-21", 30, now)).toBe("expiring_soon");
  });

  it("keeps approved documents as approved at 31 days (beyond warning threshold)", () => {
    expect(computeDocumentExpiryStatus("approved", "2027-01-22", 30, now)).toBe("approved");
  });

  it("keeps approved status when expiresAt is null", () => {
    expect(computeDocumentExpiryStatus("approved", null, 30, now)).toBe("approved");
  });

  it("does not override non-approved workflow statuses", () => {
    expect(computeDocumentExpiryStatus("missing", "2026-12-01", 30, now)).toBe("missing");
    expect(computeDocumentExpiryStatus("pending_review", "2026-12-01", 30, now)).toBe("pending_review");
    expect(computeDocumentExpiryStatus("rejected", "2026-12-01", 30, now)).toBe("rejected");
  });
});

describe("isDocumentCompliant", () => {
  it("treats approved and expiring_soon as compliant", () => {
    expect(isDocumentCompliant("approved")).toBe(true);
    expect(isDocumentCompliant("expiring_soon")).toBe(true);
  });

  it("treats expired, missing, uploaded, pending_review, and rejected as non-compliant", () => {
    expect(isDocumentCompliant("expired")).toBe(false);
    expect(isDocumentCompliant("missing")).toBe(false);
    expect(isDocumentCompliant("uploaded")).toBe(false);
    expect(isDocumentCompliant("pending_review")).toBe(false);
    expect(isDocumentCompliant("rejected")).toBe(false);
  });
});
