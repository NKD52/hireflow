import type { DocumentStatus } from "@/types/domain";

const EXPIRY_TRACKED_STATUSES: ReadonlySet<DocumentStatus> = new Set([
  "approved",
  "expiring_soon",
  "expired",
]);

function toUtcDateOnlyMs(input: string | Date): number | null {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) {
      return null;
    }
    return Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate());
  }

  const trimmed = input.trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]) - 1;
    const day = Number(dateOnlyMatch[3]);
    return Date.UTC(year, month, day);
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
}

export function computeDocumentExpiryStatus(
  status: DocumentStatus,
  expiresAt: string | Date | null,
  warningDays = 30,
  now: Date = new Date()
): DocumentStatus {
  if (!EXPIRY_TRACKED_STATUSES.has(status)) {
    return status;
  }

  if (!expiresAt) {
    return "approved";
  }

  const expiryMs = toUtcDateOnlyMs(expiresAt);
  const todayMs = toUtcDateOnlyMs(now);

  if (expiryMs === null || todayMs === null) {
    return status;
  }

  const msPerDay = 24 * 60 * 60 * 1000;
  const daysRemaining = Math.floor((expiryMs - todayMs) / msPerDay);

  if (daysRemaining < 0) {
    return "expired";
  }

  if (daysRemaining <= Math.max(0, warningDays)) {
    return "expiring_soon";
  }

  return "approved";
}

export function isDocumentCompliant(status: DocumentStatus): boolean {
  return status === "approved" || status === "expiring_soon";
}
