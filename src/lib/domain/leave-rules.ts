const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5]; // Monday (1) through Friday (5)
const NON_CONFLICTING_STATUSES = new Set(["rejected", "cancelled"]);
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toUtcDateOnlyMs(input: string | Date): number | null {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) {
      return null;
    }
    return Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate());
  }

  const trimmed = input.trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]) - 1;
    const day = Number(dateOnlyMatch[3]);
    const ms = Date.UTC(year, month, day);
    const check = new Date(ms);
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month ||
      check.getUTCDate() !== day
    ) {
      return null;
    }
    return ms;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
}

/**
 * Counts working days (inclusive) between startDate and endDate, excluding
 * non-working days of the week and any organization holiday dates.
 * Returns 0 if either date is invalid or endDate < startDate.
 */
export function calculateWorkingDays(
  startDate: string | Date,
  endDate: string | Date,
  holidayDates: string[],
  workingDays: number[] = DEFAULT_WORKING_DAYS
): number {
  const startMs = toUtcDateOnlyMs(startDate);
  const endMs = toUtcDateOnlyMs(endDate);

  if (startMs === null || endMs === null || endMs < startMs) {
    return 0;
  }

  const workingDaySet = new Set(workingDays);
  const holidayMsSet = new Set<number>();
  for (const holiday of holidayDates) {
    const ms = toUtcDateOnlyMs(holiday);
    if (ms !== null) {
      holidayMsSet.add(ms);
    }
  }

  let count = 0;
  for (let currentMs = startMs; currentMs <= endMs; currentMs += MS_PER_DAY) {
    const dayOfWeek = new Date(currentMs).getUTCDay();
    if (workingDaySet.has(dayOfWeek) && !holidayMsSet.has(currentMs)) {
      count += 1;
    }
  }

  return count;
}

export interface ExistingLeaveRange {
  id: string;
  startDate: string;
  endDate: string;
  status: string;
}

/**
 * Checks whether [startDate, endDate] overlaps any existing non-rejected and
 * non-cancelled leave requests. Optionally excludes a request by ID.
 */
export function hasOverlappingLeave(
  startDate: string,
  endDate: string,
  existing: Array<ExistingLeaveRange>,
  excludeId?: string
): { overlaps: boolean; conflictingIds: string[] } {
  const startMs = toUtcDateOnlyMs(startDate);
  const endMs = toUtcDateOnlyMs(endDate);

  if (startMs === null || endMs === null || endMs < startMs) {
    return { overlaps: false, conflictingIds: [] };
  }

  const conflictingIds: string[] = [];

  for (const item of existing) {
    if (excludeId && item.id === excludeId) {
      continue;
    }
    if (NON_CONFLICTING_STATUSES.has(item.status.toLowerCase())) {
      continue;
    }

    const itemStartMs = toUtcDateOnlyMs(item.startDate);
    const itemEndMs = toUtcDateOnlyMs(item.endDate);
    if (itemStartMs === null || itemEndMs === null) {
      continue;
    }

    if (startMs <= itemEndMs && endMs >= itemStartMs) {
      conflictingIds.push(item.id);
    }
  }

  return {
    overlaps: conflictingIds.length > 0,
    conflictingIds,
  };
}

/**
 * Validates that a leave request has positive working days and, for paid leave,
 * does not exceed the employee's remaining balance.
 */
export function validateLeaveBalance(
  workingDays: number,
  remainingDays: number,
  isPaid: boolean
): { ok: true } | { ok: false; error: string } {
  if (!Number.isFinite(workingDays) || workingDays <= 0) {
    return {
      ok: false,
      error: "Leave request must include at least 1 working day.",
    };
  }

  if (isPaid && workingDays > remainingDays) {
    return {
      ok: false,
      error: `Insufficient leave balance: ${remainingDays} remaining, ${workingDays} requested.`,
    };
  }

  return { ok: true };
}
