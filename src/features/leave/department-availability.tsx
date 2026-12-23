"use client";

import * as React from "react";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusIndicator } from "@/components/shared/status-indicator";
import { EmptyState } from "@/components/shared/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils/cn";
import type { DepartmentAvailabilityItem } from "@/services/leave.service";

export interface DepartmentAvailabilityProps {
  items: DepartmentAvailabilityItem[];
  range: { from: string; to: string };
  loading?: boolean;
  onRangeChange: (from: string, to: string) => void;
}

function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function DepartmentAvailability({
  items,
  range,
  loading = false,
  onRangeChange,
}: DepartmentAvailabilityProps) {
  const [from, setFrom] = React.useState(range.from);
  const [to, setTo] = React.useState(range.to);

  React.useEffect(() => {
    setFrom(range.from);
    setTo(range.to);
  }, [range.from, range.to]);

  function applyPreset(days: number) {
    const today = new Date().toISOString().slice(0, 10);
    const nextTo = addDaysIso(today, days);
    setFrom(today);
    setTo(nextTo);
    onRangeChange(today, nextTo);
  }

  function handleApply(e: React.FormEvent) {
    e.preventDefault();
    if (!from || !to || to < from) return;
    onRangeChange(from, to);
  }

  const totalHeadcount = items.reduce((acc, d) => acc + d.totalHeadcount, 0);
  const totalOnLeave = items.reduce((acc, d) => acc + d.onLeaveCount, 0);
  const totalAvailable = items.reduce((acc, d) => acc + d.availableCount, 0);
  const overallPercent =
    totalHeadcount > 0 ? Math.round((totalAvailable / totalHeadcount) * 100) : 100;

  return (
    <div className="space-y-4">
      {/* Range Controls */}
      <form
        onSubmit={handleApply}
        className="flex flex-wrap items-end justify-between gap-3 rounded-[8px] border border-border bg-surface p-4"
      >
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="avail-from" className="text-xs">
              From date
            </Label>
            <Input
              id="avail-from"
              type="date"
              value={from}
              onChange={(e) => {
                const next = e.target.value;
                setFrom(next);
                if (to && next > to) setTo(next);
              }}
              className="h-8 w-40 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="avail-to" className="text-xs">
              To date
            </Label>
            <Input
              id="avail-to"
              type="date"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
              className="h-8 w-40 text-xs"
            />
          </div>
          <Button type="submit" size="sm" disabled={loading || !from || !to || to < from}>
            {loading ? "Updating..." : "Apply range"}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => applyPreset(0)}
          >
            Today
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => applyPreset(6)}
          >
            Next 7 days
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => applyPreset(29)}
          >
            Next 30 days
          </Button>
        </div>
      </form>

      {/* Summary Bar */}
      <div className="grid grid-cols-2 divide-y divide-border overflow-hidden rounded-[8px] border border-border bg-surface sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-3.5">
          <p className="text-xs text-muted-foreground">Active workforce</p>
          <p className="mt-1 tabular-nums text-xl font-semibold text-foreground">
            {totalHeadcount}
          </p>
        </div>
        <div className="p-3.5">
          <p className="text-xs text-muted-foreground">Available</p>
          <p className="mt-1 tabular-nums text-xl font-semibold text-foreground">
            {totalAvailable}
          </p>
        </div>
        <div className="p-3.5">
          <p className="text-xs text-muted-foreground">Approved on leave</p>
          <p className="mt-1 tabular-nums text-xl font-semibold text-foreground">
            {totalOnLeave}
          </p>
        </div>
        <div className="p-3.5">
          <p className="text-xs text-muted-foreground">Overall coverage</p>
          <p className="mt-1 tabular-nums text-xl font-semibold text-foreground">
            {overallPercent}%
          </p>
        </div>
      </div>

      {/* Department Availability Table */}
      {items.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title="No departments configured"
          description="Create departments in Settings to monitor team availability."
        />
      ) : (
        <div
          className={cn(
            "overflow-hidden rounded-[8px] border border-border bg-surface",
            loading && "opacity-75 transition-opacity",
          )}
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Department</TableHead>
                <TableHead className="text-right">Headcount</TableHead>
                <TableHead className="text-right">On leave</TableHead>
                <TableHead className="text-right">Pending</TableHead>
                <TableHead className="text-right">Available</TableHead>
                <TableHead className="w-48">Coverage</TableHead>
                <TableHead>Scheduled absences</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((dept) => {
                const tone =
                  dept.availabilityPercent >= 85
                    ? "success"
                    : dept.availabilityPercent >= 70
                      ? "warning"
                      : "error";

                return (
                  <TableRow key={dept.departmentId}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground">
                          {dept.departmentName}
                        </span>
                        <span className="rounded-[4px] border border-border bg-subtle px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {dept.departmentCode}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {dept.totalHeadcount}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {dept.onLeaveCount}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">
                      {dept.pendingCount}
                    </TableCell>
                    <TableCell className="text-right tabular-nums font-medium">
                      {dept.availableCount}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-[2px] border border-border bg-subtle">
                          <div
                            className={cn(
                              "h-full",
                              tone === "success" && "bg-success",
                              tone === "warning" && "bg-warning",
                              tone === "error" && "bg-error",
                            )}
                            style={{ width: `${dept.availabilityPercent}%` }}
                          />
                        </div>
                        <StatusIndicator
                          tone={tone}
                          label={`${dept.availabilityPercent}%`}
                          className="tabular-nums"
                        />
                      </div>
                    </TableCell>
                    <TableCell>
                      {dept.onLeaveEmployees.length === 0 ? (
                        <span className="text-xs text-muted-foreground">Full coverage</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {dept.onLeaveEmployees.slice(0, 3).map((emp) => (
                            <span
                              key={`${emp.id}-${emp.startDate}`}
                              className="inline-flex items-center gap-1.5 rounded-[4px] border border-border bg-subtle px-2 py-0.5 text-xs text-foreground"
                              title={`${emp.fullName}: ${emp.leaveTypeName} (${emp.startDate} to ${emp.endDate})`}
                            >
                              <span
                                aria-hidden="true"
                                className={cn(
                                  "inline-block h-1.5 w-1.5 shrink-0 rounded-[1px]",
                                  emp.status === "approved" ? "bg-success" : "bg-warning",
                                )}
                              />
                              <span>{emp.fullName}</span>
                            </span>
                          ))}
                          {dept.onLeaveEmployees.length > 3 ? (
                            <span className="self-center tabular-nums text-xs text-muted-foreground">
                              +{dept.onLeaveEmployees.length - 3} more
                            </span>
                          ) : null}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
