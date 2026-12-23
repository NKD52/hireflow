"use client";

import * as React from "react";
import { toast } from "sonner";
import { AlertTriangle, CalendarDays } from "lucide-react";
import {
  calculateWorkingDays,
  hasOverlappingLeave,
  validateLeaveBalance,
} from "@/lib/domain/leave-rules";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { OrgRole } from "@/types/domain";
import type {
  CalendarLeaveEvent,
  HolidayItem,
  LeaveBalanceSummary,
  LeaveEmployeeOption,
  LeaveTypeSummary,
} from "@/services/leave.service";

export interface LeaveRequestDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: OrgRole;
  currentEmployeeId: string | null;
  leaveTypes: LeaveTypeSummary[];
  holidays: HolidayItem[];
  workingDays: number[];
  employees: LeaveEmployeeOption[];
  employeeBalancesByEmployee: Record<string, LeaveBalanceSummary[]>;
  existingEvents: CalendarLeaveEvent[];
  onSubmitted: () => void | Promise<void>;
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function expandHolidayDatesForRange(
  holidays: HolidayItem[],
  startDate: string,
  endDate: string,
): string[] {
  const startYear = Number(startDate.slice(0, 4)) || new Date().getUTCFullYear();
  const endYear = Number(endDate.slice(0, 4)) || startYear;
  const dates = new Set<string>();
  for (const h of holidays) {
    dates.add(h.holidayDate);
    if (h.isRecurring && /^\d{4}-\d{2}-\d{2}$/.test(h.holidayDate)) {
      const md = h.holidayDate.slice(4);
      for (let y = startYear; y <= endYear; y += 1) {
        dates.add(`${y}${md}`);
      }
    }
  }
  return Array.from(dates);
}

export function LeaveRequestDialog({
  open,
  onOpenChange,
  role,
  currentEmployeeId,
  leaveTypes,
  holidays,
  workingDays,
  employees,
  employeeBalancesByEmployee,
  existingEvents,
  onSubmitted,
}: LeaveRequestDialogProps) {
  const isHrOrAdmin = role === "admin" || role === "hr_manager";
  const defaultEmployeeId = currentEmployeeId ?? employees[0]?.id ?? "";
  const defaultLeaveTypeId = leaveTypes[0]?.id ?? "";

  const [employeeId, setEmployeeId] = React.useState(defaultEmployeeId);
  const [leaveTypeId, setLeaveTypeId] = React.useState(defaultLeaveTypeId);
  const [startDate, setStartDate] = React.useState(getTodayIso());
  const [endDate, setEndDate] = React.useState(getTodayIso());
  const [reason, setReason] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setEmployeeId(currentEmployeeId ?? employees[0]?.id ?? "");
      setLeaveTypeId(leaveTypes[0]?.id ?? "");
      const today = getTodayIso();
      setStartDate(today);
      setEndDate(today);
      setReason("");
      setErrorMessage(null);
    }
  }, [open, currentEmployeeId, employees, leaveTypes]);

  const effectiveEmployeeId = isHrOrAdmin ? employeeId : (currentEmployeeId ?? "");
  const selectedLeaveType = leaveTypes.find((lt) => lt.id === leaveTypeId) ?? null;

  const holidayDates = React.useMemo(
    () => expandHolidayDatesForRange(holidays, startDate, endDate),
    [holidays, startDate, endDate],
  );

  const computedWorkingDays = React.useMemo(
    () => calculateWorkingDays(startDate, endDate, holidayDates, workingDays),
    [startDate, endDate, holidayDates, workingDays],
  );

  const employeeBalances = effectiveEmployeeId
    ? (employeeBalancesByEmployee[effectiveEmployeeId] ?? [])
    : [];
  const selectedBalance = employeeBalances.find((b) => b.leaveTypeId === leaveTypeId) ?? null;
  const remainingDays = selectedBalance?.remainingDays ?? 0;

  const overlapResult = React.useMemo(() => {
    if (!effectiveEmployeeId || !startDate || !endDate) {
      return { overlaps: false, conflictingIds: [] as string[] };
    }
    const empEvents = existingEvents
      .filter((ev) => ev.employeeId === effectiveEmployeeId)
      .map((ev) => ({
        id: ev.id,
        startDate: ev.startDate,
        endDate: ev.endDate,
        status: ev.status,
      }));
    return hasOverlappingLeave(startDate, endDate, empEvents);
  }, [effectiveEmployeeId, startDate, endDate, existingEvents]);

  const balanceCheck = React.useMemo(() => {
    if (!selectedLeaveType) {
      return { ok: false as const, error: "Select a leave type." };
    }
    return validateLeaveBalance(
      computedWorkingDays,
      remainingDays,
      selectedLeaveType.isPaid,
    );
  }, [computedWorkingDays, remainingDays, selectedLeaveType]);

  const canSubmit =
    Boolean(effectiveEmployeeId) &&
    Boolean(leaveTypeId) &&
    Boolean(startDate) &&
    Boolean(endDate) &&
    endDate >= startDate &&
    balanceCheck.ok &&
    !overlapResult.overlaps &&
    !submitting;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId: effectiveEmployeeId,
          leaveTypeId,
          startDate,
          endDate,
          reason: reason.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error?.message ?? "Failed to submit leave request.";
        setErrorMessage(msg);
        toast.error(msg);
        return;
      }

      toast.success("Leave request submitted for review.");
      onOpenChange(false);
      await onSubmitted();
    } catch {
      const msg = "Network error while submitting leave request.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={submitting ? undefined : onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Request leave</DialogTitle>
          <DialogDescription>
            Working days automatically exclude organization non-working days and public holidays.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {isHrOrAdmin ? (
            <div className="space-y-1.5">
              <Label htmlFor="leave-employee">Employee</Label>
              <Select value={employeeId} onValueChange={setEmployeeId}>
                <SelectTrigger id="leave-employee">
                  <SelectValue placeholder="Select employee" />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((emp) => (
                    <SelectItem key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.employeeCode})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="leave-type">Leave type</Label>
            <Select value={leaveTypeId} onValueChange={setLeaveTypeId}>
              <SelectTrigger id="leave-type">
                <SelectValue placeholder="Select leave type" />
              </SelectTrigger>
              <SelectContent>
                {leaveTypes.map((lt) => (
                  <SelectItem key={lt.id} value={lt.id}>
                    {lt.name} ({lt.isPaid ? "Paid" : "Unpaid"})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="leave-start-date">Start date</Label>
              <Input
                id="leave-start-date"
                type="date"
                value={startDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setStartDate(next);
                  if (endDate && next > endDate) {
                    setEndDate(next);
                  }
                }}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="leave-end-date">End date</Label>
              <Input
                id="leave-end-date"
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Live Calculation & Balance Strip */}
          <div className="grid grid-cols-2 divide-x divide-border rounded-[6px] border border-border bg-subtle">
            <div className="p-3">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <CalendarDays className="h-3.5 w-3.5" />
                <span>Working days</span>
              </div>
              <p className="mt-1 tabular-nums text-lg font-semibold text-foreground">
                {computedWorkingDays}{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  {computedWorkingDays === 1 ? "day" : "days"}
                </span>
              </p>
            </div>
            <div className="p-3">
              <div className="text-xs text-muted-foreground">
                Remaining balance
              </div>
              {selectedLeaveType?.isPaid ? (
                <p className="mt-1 tabular-nums text-lg font-semibold text-foreground">
                  {remainingDays}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    days ({Math.max(0, remainingDays - computedWorkingDays)} after)
                  </span>
                </p>
              ) : (
                <p className="mt-1 text-sm font-medium text-muted-foreground">
                  Unpaid leave (no deduction)
                </p>
              )}
            </div>
          </div>

          {/* Overlap Warning */}
          {overlapResult.overlaps ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[6px] border border-warning bg-subtle px-3 py-2.5 text-xs text-foreground"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <div>
                <p className="font-medium">Overlapping leave detected</p>
                <p className="mt-0.5 text-muted-foreground">
                  This date range overlaps an existing pending or approved leave request for this
                  employee. Adjust the dates before submitting.
                </p>
              </div>
            </div>
          ) : null}

          {/* Balance / Working Day Validation Error */}
          {!balanceCheck.ok ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[6px] border border-error bg-subtle px-3 py-2.5 text-xs text-foreground"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-error" />
              <span>{balanceCheck.error}</span>
            </div>
          ) : null}

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-[6px] border border-error bg-subtle px-3 py-2 text-xs text-error"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="leave-reason">Reason (optional)</Label>
            <Textarea
              id="leave-reason"
              rows={3}
              maxLength={500}
              placeholder="Add coverage notes or context for your reviewer..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {submitting ? "Submitting..." : "Submit request"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
