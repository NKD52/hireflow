"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  CalendarDays,
  Check,
  Plus,
  RefreshCw,
  Search,
  X,
  Ban,
} from "lucide-react";
import { AvatarSquare } from "@/components/shared/avatar-square";
import {
  StatusIndicator,
  type StatusTone,
} from "@/components/shared/status-indicator";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LeaveRequestDialog } from "@/features/leave/leave-request-dialog";
import { LeaveCalendar } from "@/features/leave/leave-calendar";
import { DepartmentAvailability } from "@/features/leave/department-availability";
import { cn } from "@/lib/utils/cn";
import type { LeaveRequestStatus, OrgRole } from "@/types/domain";
import type {
  LeaveOverviewData,
  LeaveRequestItem,
} from "@/services/leave.service";

export interface LeaveViewProps {
  initialData: LeaveOverviewData;
  role: OrgRole;
  currentEmployeeId: string | null;
}

const STATUS_META: Record<LeaveRequestStatus, { tone: StatusTone; label: string }> = {
  pending: { tone: "warning", label: "Pending" },
  approved: { tone: "success", label: "Approved" },
  rejected: { tone: "error", label: "Rejected" },
  cancelled: { tone: "neutral", label: "Cancelled" },
};

export function LeaveView({
  initialData,
  role,
  currentEmployeeId,
}: LeaveViewProps) {
  const isHrOrAdmin = role === "admin" || role === "hr_manager";

  const [data, setData] = React.useState<LeaveOverviewData>(initialData);
  const [refreshing, setRefreshing] = React.useState(false);

  // Filters for Requests & History
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [leaveTypeFilter, setLeaveTypeFilter] = React.useState<string>("all");
  const [departmentFilter, setDepartmentFilter] = React.useState<string>("all");

  // Availability range state
  const [availRange, setAvailRange] = React.useState(initialData.availabilityRange);
  const [availLoading, setAvailLoading] = React.useState(false);

  // Dialog states
  const [requestDialogOpen, setRequestDialogOpen] = React.useState(false);
  const [approvingId, setApprovingId] = React.useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = React.useState<LeaveRequestItem | null>(null);
  const [rejectReason, setRejectReason] = React.useState("");
  const [rejectSubmitting, setRejectSubmitting] = React.useState(false);
  const [cancelTarget, setCancelTarget] = React.useState<LeaveRequestItem | null>(null);

  const fetchOverview = React.useCallback(
    async (opts?: { availFrom?: string; availTo?: string; quiet?: boolean }) => {
      const from = opts?.availFrom ?? availRange.from;
      const to = opts?.availTo ?? availRange.to;
      if (!opts?.quiet) setRefreshing(true);
      try {
        const params = new URLSearchParams();
        if (from) params.set("availFrom", from);
        if (to) params.set("availTo", to);

        const res = await fetch(`/api/leave?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => null);
          toast.error(errBody?.error?.message ?? "Failed to refresh leave data.");
          return;
        }
        const next: LeaveOverviewData = await res.json();
        setData(next);
        setAvailRange(next.availabilityRange);
      } catch {
        toast.error("Network error while refreshing leave data.");
      } finally {
        setRefreshing(false);
      }
    },
    [availRange.from, availRange.to],
  );

  async function handleAvailabilityRangeChange(from: string, to: string) {
    setAvailLoading(true);
    try {
      await fetchOverview({ availFrom: from, availTo: to, quiet: true });
    } finally {
      setAvailLoading(false);
    }
  }

  async function handleApprove(item: LeaveRequestItem) {
    setApprovingId(item.id);
    try {
      const res = await fetch(`/api/leave/${item.id}/approve`, {
        method: "POST",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(body?.error?.message ?? "Could not approve leave request.");
        return;
      }
      toast.success(`Approved ${item.leaveTypeName} for ${item.employeeName}.`);
      await fetchOverview({ quiet: true });
    } catch {
      toast.error("Network error while approving leave request.");
    } finally {
      setApprovingId(null);
    }
  }

  async function handleRejectSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rejectTarget) return;
    const trimmed = rejectReason.trim();
    if (trimmed.length < 3) {
      toast.error("Please provide a rejection reason (at least 3 characters).");
      return;
    }

    setRejectSubmitting(true);
    try {
      const res = await fetch(`/api/leave/${rejectTarget.id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: trimmed }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(body?.error?.message ?? "Could not reject leave request.");
        return;
      }
      toast.success(`Rejected ${rejectTarget.employeeName}'s leave request.`);
      setRejectTarget(null);
      setRejectReason("");
      await fetchOverview({ quiet: true });
    } catch {
      toast.error("Network error while rejecting leave request.");
    } finally {
      setRejectSubmitting(false);
    }
  }

  async function handleCancelConfirm() {
    if (!cancelTarget) return;
    const res = await fetch(`/api/leave/${cancelTarget.id}/cancel`, {
      method: "POST",
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      toast.error(body?.error?.message ?? "Could not cancel leave request.");
      return;
    }
    toast.success(
      cancelTarget.status === "approved" && cancelTarget.isPaid
        ? `Cancelled leave and refunded ${cancelTarget.workingDays} working ${cancelTarget.workingDays === 1 ? "day" : "days"}.`
        : "Leave request cancelled.",
    );
    setCancelTarget(null);
    await fetchOverview({ quiet: true });
  }

  const filteredRequests = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.requests.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (leaveTypeFilter !== "all" && r.leaveTypeId !== leaveTypeFilter) return false;
      if (departmentFilter !== "all" && r.departmentId !== departmentFilter) return false;
      if (q) {
        const hay = [
          r.employeeName,
          r.employeeCode,
          r.leaveTypeName,
          r.departmentName ?? "",
          r.reason ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.requests, search, statusFilter, leaveTypeFilter, departmentFilter]);

  const hasFilters =
    Boolean(search.trim()) ||
    statusFilter !== "all" ||
    leaveTypeFilter !== "all" ||
    departmentFilter !== "all";

  const canRequestLeave =
    data.leaveTypes.length > 0 && (isHrOrAdmin ? data.employees.length > 0 : Boolean(currentEmployeeId));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Leave management
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {isHrOrAdmin
              ? "Review team leave requests, track balances, and monitor department coverage."
              : "Track your leave balances, submit time-off requests, and view team availability."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchOverview()}
            disabled={refreshing}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
            <span>Refresh</span>
          </Button>
          <Button
            size="sm"
            onClick={() => setRequestDialogOpen(true)}
            disabled={!canRequestLeave}
          >
            <Plus className="h-4 w-4" />
            <span>Request leave</span>
          </Button>
        </div>
      </div>

      {/* Unified Hairline-Divided Balances / Summary Strip */}
      {data.balances.length > 0 ? (
        <section
          aria-label="Leave balances"
          className={cn(
            "grid grid-cols-1 divide-y divide-border overflow-hidden rounded-[8px] border border-border bg-surface sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x",
            refreshing && "opacity-75 transition-opacity",
          )}
        >
          {data.balances.map((bal, idx) => (
            <div
              key={bal.id}
              className={cn(
                "flex flex-col justify-between gap-2 p-4",
                idx >= 2 && "sm:border-t sm:border-border lg:border-t-0",
                idx % 2 === 1 && "sm:border-l sm:border-border lg:border-l-0",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  {bal.leaveTypeName}
                </span>
                <StatusIndicator
                  tone={bal.isPaid ? "accent" : "neutral"}
                  label={bal.isPaid ? "Paid" : "Unpaid"}
                />
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="tabular-nums text-2xl font-semibold tracking-tight text-foreground">
                  {bal.remainingDays}
                </span>
                <span className="tabular-nums text-xs text-muted-foreground">
                  / {bal.allocatedDays} days left
                </span>
              </div>
              <span className="tabular-nums text-[11px] text-muted-foreground">
                Used: {bal.usedDays} {bal.usedDays === 1 ? "day" : "days"} · {bal.year}
              </span>
            </div>
          ))}
        </section>
      ) : (
        <section
          aria-label="Leave overview metrics"
          className={cn(
            "grid grid-cols-1 divide-y divide-border overflow-hidden rounded-[8px] border border-border bg-surface sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x",
            refreshing && "opacity-75 transition-opacity",
          )}
        >
          <div className="flex flex-col justify-between gap-2 p-4">
            <span className="text-xs font-medium text-muted-foreground">
              Pending approvals
            </span>
            <span className="tabular-nums text-2xl font-semibold tracking-tight text-foreground">
              {data.summary.pendingCount}
            </span>
            <span className="text-[11px] text-muted-foreground">
              Awaiting HR or Admin review
            </span>
          </div>
          <div className="flex flex-col justify-between gap-2 p-4 sm:border-l sm:border-border lg:border-l-0">
            <span className="text-xs font-medium text-muted-foreground">
              Approved this month
            </span>
            <span className="tabular-nums text-2xl font-semibold tracking-tight text-foreground">
              {data.summary.approvedThisMonth}
            </span>
            <span className="text-[11px] text-muted-foreground">
              Scheduled time-off requests
            </span>
          </div>
          <div className="flex flex-col justify-between gap-2 p-4 sm:border-t sm:border-border lg:border-t-0">
            <span className="text-xs font-medium text-muted-foreground">
              Team on leave today
            </span>
            <span className="tabular-nums text-2xl font-semibold tracking-tight text-foreground">
              {data.summary.onLeaveToday}
            </span>
            <span className="text-[11px] text-muted-foreground">
              Approved absences active today
            </span>
          </div>
          <div className="flex flex-col justify-between gap-2 p-4 sm:border-l sm:border-t sm:border-border lg:border-l-0 lg:border-t-0">
            <span className="text-xs font-medium text-muted-foreground">
              Upcoming holidays
            </span>
            <span className="tabular-nums text-2xl font-semibold tracking-tight text-foreground">
              {data.summary.upcomingHolidaysCount}
            </span>
            <span className="text-[11px] text-muted-foreground">
              Excluded from working-day counts
            </span>
          </div>
        </section>
      )}

      {/* Main Tabs */}
      <Tabs defaultValue="requests">
        <TabsList className="w-fit">
          <TabsTrigger value="requests">
            Requests &amp; History ({data.requests.length})
          </TabsTrigger>
          <TabsTrigger value="calendar">Calendar</TabsTrigger>
          <TabsTrigger value="availability">Department Availability</TabsTrigger>
        </TabsList>

        {/* Tab 1: Requests & History */}
        <TabsContent value="requests" className="space-y-3">
          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2 rounded-[8px] border border-border bg-surface p-3">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee, leave type, or reason..."
                className="h-8 pl-8 text-xs"
              />
            </div>

            <div className="w-36">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-40">
              <Select value={leaveTypeFilter} onValueChange={setLeaveTypeFilter}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="All leave types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All leave types</SelectItem>
                  {data.leaveTypes.map((lt) => (
                    <SelectItem key={lt.id} value={lt.id}>
                      {lt.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {isHrOrAdmin ? (
              <div className="w-44">
                <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="All departments" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All departments</SelectItem>
                    {data.departments.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            {hasFilters ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("all");
                  setLeaveTypeFilter("all");
                  setDepartmentFilter("all");
                }}
              >
                Reset
              </Button>
            ) : null}
          </div>

          {/* Requests Table */}
          {filteredRequests.length === 0 ? (
            <EmptyState
              icon={<CalendarDays />}
              title={hasFilters ? "No matching leave requests" : "No leave requests yet"}
              description={
                hasFilters
                  ? "Try adjusting your status, leave type, or department filters."
                  : "Submit a new leave request to start tracking time off."
              }
              action={
                hasFilters ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearch("");
                      setStatusFilter("all");
                      setLeaveTypeFilter("all");
                      setDepartmentFilter("all");
                    }}
                  >
                    Clear filters
                  </Button>
                ) : canRequestLeave ? (
                  <Button size="sm" onClick={() => setRequestDialogOpen(true)}>
                    <Plus className="h-4 w-4" />
                    <span>Request leave</span>
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-hidden rounded-[8px] border border-border bg-surface">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    <TableHead>Leave type</TableHead>
                    <TableHead>Date range</TableHead>
                    <TableHead className="text-right">Working days</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Notes</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRequests.map((req) => {
                    const meta = STATUS_META[req.status];
                    const canCancel =
                      (req.status === "pending" || req.status === "approved") &&
                      (isHrOrAdmin || req.employeeId === currentEmployeeId);

                    return (
                      <TableRow key={req.id}>
                        <TableCell>
                          <div className="flex items-center gap-2.5">
                            <AvatarSquare name={req.employeeName} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate font-medium text-foreground">
                                {req.employeeName}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                {req.employeeCode}
                                {req.departmentName ? ` · ${req.departmentName}` : ""}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <p className="font-medium text-foreground">
                            {req.leaveTypeName}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {req.isPaid ? "Paid" : "Unpaid"}
                          </p>
                        </TableCell>
                        <TableCell className="tabular-nums text-xs text-foreground">
                          {req.startDate} to {req.endDate}
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-medium">
                          {req.workingDays}
                        </TableCell>
                        <TableCell>
                          <StatusIndicator
                            tone={meta.tone}
                            label={meta.label}
                            variant="tag"
                          />
                        </TableCell>
                        <TableCell className="max-w-[240px]">
                          {req.rejectionReason ? (
                            <p className="truncate text-xs text-error" title={req.rejectionReason}>
                              Rejected: {req.rejectionReason}
                            </p>
                          ) : req.reason ? (
                            <p className="truncate text-xs text-muted-foreground" title={req.reason}>
                              {req.reason}
                            </p>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {isHrOrAdmin && req.status === "pending" ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-xs"
                                  disabled={approvingId === req.id}
                                  onClick={() => handleApprove(req)}
                                >
                                  <Check className="h-3.5 w-3.5 text-success" />
                                  <span>
                                    {approvingId === req.id ? "Approving..." : "Approve"}
                                  </span>
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-xs"
                                  disabled={approvingId === req.id}
                                  onClick={() => {
                                    setRejectTarget(req);
                                    setRejectReason("");
                                  }}
                                >
                                  <X className="h-3.5 w-3.5 text-error" />
                                  <span>Reject</span>
                                </Button>
                              </>
                            ) : null}

                            {canCancel ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs"
                                onClick={() => setCancelTarget(req)}
                              >
                                <Ban className="h-3.5 w-3.5" />
                                <span>Cancel</span>
                              </Button>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        {/* Tab 2: Calendar */}
        <TabsContent value="calendar">
          <LeaveCalendar
            events={data.calendarEvents}
            holidays={data.holidays}
            workingDays={data.workingDays}
            departments={data.departments}
          />
        </TabsContent>

        {/* Tab 3: Department Availability */}
        <TabsContent value="availability">
          <DepartmentAvailability
            items={data.departmentAvailability}
            range={availRange}
            loading={availLoading}
            onRangeChange={handleAvailabilityRangeChange}
          />
        </TabsContent>
      </Tabs>

      {/* Request Leave Dialog */}
      <LeaveRequestDialog
        open={requestDialogOpen}
        onOpenChange={setRequestDialogOpen}
        role={role}
        currentEmployeeId={currentEmployeeId}
        leaveTypes={data.leaveTypes}
        holidays={data.holidays}
        workingDays={data.workingDays}
        employees={data.employees}
        employeeBalancesByEmployee={data.employeeBalancesByEmployee}
        existingEvents={data.calendarEvents}
        onSubmitted={() => fetchOverview({ quiet: true })}
      />

      {/* Reject Reason Dialog */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open && !rejectSubmitting) {
            setRejectTarget(null);
            setRejectReason("");
          }
        }}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Reject leave request</DialogTitle>
            <DialogDescription>
              {rejectTarget
                ? `Provide a clear reason for rejecting ${rejectTarget.employeeName}'s ${rejectTarget.leaveTypeName} (${rejectTarget.startDate} to ${rejectTarget.endDate}).`
                : null}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRejectSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reject-reason">Rejection reason</Label>
              <Textarea
                id="reject-reason"
                rows={3}
                required
                minLength={3}
                maxLength={500}
                placeholder="Explain coverage constraints or scheduling conflicts..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={rejectSubmitting}
                onClick={() => {
                  setRejectTarget(null);
                  setRejectReason("");
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={rejectSubmitting || rejectReason.trim().length < 3}
              >
                {rejectSubmitting ? "Rejecting..." : "Reject request"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Cancel Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
        title="Cancel leave request"
        description={
          cancelTarget
            ? cancelTarget.status === "approved" && cancelTarget.isPaid
              ? `Cancelling this approved ${cancelTarget.leaveTypeName} request will atomically refund ${cancelTarget.workingDays} working ${cancelTarget.workingDays === 1 ? "day" : "days"} back to ${cancelTarget.employeeName}'s leave balance.`
              : `Are you sure you want to cancel ${cancelTarget.employeeName}'s ${cancelTarget.leaveTypeName} request (${cancelTarget.startDate} to ${cancelTarget.endDate})?`
            : undefined
        }
        confirmLabel="Cancel leave"
        cancelLabel="Keep request"
        destructive
        onConfirm={handleCancelConfirm}
      />
    </div>
  );
}
