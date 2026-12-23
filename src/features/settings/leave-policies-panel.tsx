"use client";

import * as React from "react";
import { toast } from "sonner";
import { Calendar, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusIndicator } from "@/components/shared/status-indicator";

interface LeaveTypeRow {
  id: string;
  name: string;
  defaultDays: number;
  isPaid: boolean;
}

interface HolidayRow {
  id: string;
  name: string;
  holidayDate: string;
  isRecurring: boolean;
}

const WEEKDAYS: { day: number; label: string }[] = [
  { day: 1, label: "Mon" },
  { day: 2, label: "Tue" },
  { day: 3, label: "Wed" },
  { day: 4, label: "Thu" },
  { day: 5, label: "Fri" },
  { day: 6, label: "Sat" },
  { day: 0, label: "Sun" },
];

export function LeavePoliciesPanel() {
  const [loading, setLoading] = React.useState(true);
  const [workingDays, setWorkingDays] = React.useState<number[]>([
    1, 2, 3, 4, 5,
  ]);
  const [leaveTypes, setLeaveTypes] = React.useState<LeaveTypeRow[]>([]);
  const [holidays, setHolidays] = React.useState<HolidayRow[]>([]);

  const [savingDays, setSavingDays] = React.useState(false);

  // Add leave type form
  const [newTypeName, setNewTypeName] = React.useState("");
  const [newTypeDays, setNewTypeDays] = React.useState("10");
  const [newTypePaid, setNewTypePaid] = React.useState(true);
  const [addingType, setAddingType] = React.useState(false);

  // Add holiday form
  const [holidayName, setHolidayName] = React.useState("");
  const [holidayDate, setHolidayDate] = React.useState("");
  const [holidayRecurring, setHolidayRecurring] = React.useState(false);
  const [addingHoliday, setAddingHoliday] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [polRes, holRes] = await Promise.all([
        fetch("/api/settings/leave-policies", { cache: "no-store" }),
        fetch("/api/settings/holidays", { cache: "no-store" }),
      ]);
      if (polRes.ok) {
        const polData = (await polRes.json()) as {
          workingDays: number[];
          leaveTypes: LeaveTypeRow[];
        };
        setWorkingDays(polData.workingDays);
        setLeaveTypes(polData.leaveTypes);
      }
      if (holRes.ok) {
        const holData = (await holRes.json()) as { holidays: HolidayRow[] };
        setHolidays(holData.holidays);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function toggleWorkingDay(day: number) {
    setWorkingDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  }

  async function handleSaveWorkingDays() {
    if (workingDays.length === 0) {
      toast.error("Select at least one working day");
      return;
    }
    setSavingDays(true);
    try {
      const res = await fetch("/api/settings/leave-policies", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "working_days", workingDays }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Failed to save working days");
      }
      toast.success("Working days schedule saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingDays(false);
    }
  }

  async function handleAddLeaveType(e: React.FormEvent) {
    e.preventDefault();
    if (!newTypeName.trim()) return;
    setAddingType(true);
    try {
      const res = await fetch("/api/settings/leave-policies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newTypeName.trim(),
          defaultDays: Number(newTypeDays) || 0,
          isPaid: newTypePaid,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Failed to create leave type");
      }
      setNewTypeName("");
      setNewTypeDays("10");
      setNewTypePaid(true);
      toast.success("Leave type added");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Create failed");
    } finally {
      setAddingType(false);
    }
  }

  async function handleAddHoliday(e: React.FormEvent) {
    e.preventDefault();
    if (!holidayName.trim() || !holidayDate) return;
    setAddingHoliday(true);
    try {
      const res = await fetch("/api/settings/holidays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: holidayName.trim(),
          holidayDate,
          isRecurring: holidayRecurring,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Failed to add holiday");
      }
      setHolidayName("");
      setHolidayDate("");
      setHolidayRecurring(false);
      toast.success("Holiday added");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Add failed");
    } finally {
      setAddingHoliday(false);
    }
  }

  async function handleDeleteHoliday(id: string) {
    try {
      const res = await fetch("/api/settings/holidays", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? "Failed to delete holiday");
      }
      toast.success("Holiday removed");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 rounded-[8px]" />
        <Skeleton className="h-48 rounded-[8px]" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Working days */}
      <section className="rounded-[8px] border border-border bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Organization Working Days
            </h2>
            <p className="text-xs text-muted-foreground">
              Non-working days are automatically excluded when employees request
              leave.
            </p>
          </div>
          <Button
            size="sm"
            onClick={handleSaveWorkingDays}
            disabled={savingDays}
          >
            <Save className="mr-1.5 h-3.5 w-3.5" />
            {savingDays ? "Saving..." : "Save Schedule"}
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((w) => {
            const checked = workingDays.includes(w.day);
            return (
              <label
                key={w.day}
                className="flex items-center gap-2 rounded-[6px] border border-border bg-canvas px-3 py-1.5 text-xs font-medium text-foreground cursor-pointer"
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={() => toggleWorkingDay(w.day)}
                />
                <span>{w.label}</span>
              </label>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Leave types */}
        <section className="rounded-[8px] border border-border bg-surface p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Leave Policies ({leaveTypes.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Annual day allocations and paid/unpaid rules enforced during leave
              approvals.
            </p>
          </div>

          <div className="divide-y divide-border rounded-[6px] border border-border">
            {leaveTypes.map((lt) => (
              <div
                key={lt.id}
                className="flex items-center justify-between px-3 py-2 text-xs"
              >
                <span className="font-medium text-foreground">{lt.name}</span>
                <div className="flex items-center gap-3">
                  <span className="font-mono-tabular text-muted-foreground">
                    {lt.defaultDays} days/yr
                  </span>
                  <StatusIndicator
                    tone={lt.isPaid ? "success" : "neutral"}
                    label={lt.isPaid ? "Paid" : "Unpaid"}
                    variant="tag"
                  />
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddLeaveType}
            className="space-y-3 border-t border-border pt-3"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="sm:col-span-2 space-y-1">
                <Label htmlFor="lt-name">New Leave Type</Label>
                <Input
                  id="lt-name"
                  placeholder="e.g. Parental Leave"
                  value={newTypeName}
                  onChange={(e) => setNewTypeName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="lt-days">Days / yr</Label>
                <Input
                  id="lt-days"
                  type="number"
                  min={0}
                  max={365}
                  value={newTypeDays}
                  onChange={(e) => setNewTypeDays(e.target.value)}
                />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                <Checkbox
                  checked={newTypePaid}
                  onCheckedChange={(v) => setNewTypePaid(v === true)}
                />
                <span>Paid leave (deducts from balance)</span>
              </label>
              <Button type="submit" size="sm" disabled={addingType}>
                <Plus className="mr-1 h-3.5 w-3.5" />
                {addingType ? "Adding..." : "Add Policy"}
              </Button>
            </div>
          </form>
        </section>

        {/* Holidays */}
        <section className="rounded-[8px] border border-border bg-surface p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Public Holidays ({holidays.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Configured holidays are excluded from working-day leave
              calculations.
            </p>
          </div>

          <div className="max-h-60 divide-y divide-border overflow-y-auto rounded-[6px] border border-border">
            {holidays.length === 0 ? (
              <div className="p-4 text-xs text-muted-foreground">
                No holidays configured yet.
              </div>
            ) : (
              holidays.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate font-medium text-foreground">
                      {h.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono-tabular text-muted-foreground">
                      {h.holidayDate}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${h.name}`}
                      onClick={() => handleDeleteHoliday(h.id)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleAddHoliday}
            className="space-y-3 border-t border-border pt-3"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="hol-name">Holiday Name</Label>
                <Input
                  id="hol-name"
                  placeholder="e.g. Independence Day"
                  value={holidayName}
                  onChange={(e) => setHolidayName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="hol-date">Date</Label>
                <Input
                  id="hol-date"
                  type="date"
                  value={holidayDate}
                  onChange={(e) => setHolidayDate(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                <Checkbox
                  checked={holidayRecurring}
                  onCheckedChange={(v) => setHolidayRecurring(v === true)}
                />
                <span>Recurring annually</span>
              </label>
              <Button type="submit" size="sm" disabled={addingHoliday}>
                <Plus className="mr-1 h-3.5 w-3.5" />
                {addingHoliday ? "Adding..." : "Add Holiday"}
              </Button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
