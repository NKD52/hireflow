import {
  format,
  formatDistanceToNowStrict,
  isValid,
  parseISO,
  subDays,
  subMonths,
} from "date-fns";

function toValidDate(date: string | Date | null | undefined): Date | null {
  if (!date) {
    return null;
  }
  const parsed = typeof date === "string" ? parseISO(date) : date;
  return isValid(parsed) ? parsed : null;
}

export function formatShortDate(date: string | Date | null | undefined): string {
  const parsed = toValidDate(date);
  if (!parsed) {
    return "-";
  }
  return format(parsed, "MMM d, yyyy");
}

export function formatRelativeDate(
  date: string | Date | null | undefined
): string {
  const parsed = toValidDate(date);
  if (!parsed) {
    return "-";
  }
  return formatDistanceToNowStrict(parsed, { addSuffix: true });
}

export function getRangeStartDate(
  range: "7d" | "30d" | "90d" | "12m",
  now: Date = new Date()
): Date {
  switch (range) {
    case "7d":
      return subDays(now, 7);
    case "30d":
      return subDays(now, 30);
    case "90d":
      return subDays(now, 90);
    case "12m":
      return subMonths(now, 12);
  }
}
