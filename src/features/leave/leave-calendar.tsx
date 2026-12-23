"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusIndicator } from "@/components/shared/status-indicator";
import { AvatarSquare } from "@/components/shared/avatar-square";
import { cn } from "@/lib/utils/cn";
import type { CalendarLeaveEvent, HolidayItem } from "@/services/leave.service";

export interface LeaveCalendarProps {
  events: CalendarLeaveEvent[];
  holidays: HolidayItem[];
  workingDays: number[];
  departments: Array<{ id: string; name: string; code: string }>;
}

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function formatIso(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

export function LeaveCalendar({
  events,
  holidays,
  workingDays,
  departments,
}: LeaveCalendarProps) {
  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);

  const [year, setYear] = React.useState(today.getUTCFullYear());
  const [month, setMonth] = React.useState(today.getUTCMonth()); // 0-indexed
  const [departmentFilter, setDepartmentFilter] = React.useState<string>("all");
  const [selectedDate, setSelectedDate] = React.useState<string>(todayIso);

  const workingDaySet = React.useMemo(() => new Set(workingDays), [workingDays]);

  const filteredEvents = React.useMemo(() => {
    if (departmentFilter === "all") return events;
    return events.filter((ev) => ev.departmentId === departmentFilter);
  }, [events, departmentFilter]);

  // Map YYYY-MM-DD -> holiday names for the displayed year (including recurring holidays)
  const holidayByDate = React.useMemo(() => {
    const map = new Map<string, string[]>();
    for (const h of holidays) {
      const targetDates = [h.holidayDate];
      if (h.isRecurring && /^\d{4}-\d{2}-\d{2}$/.test(h.holidayDate)) {
        const recurringInYear = `${year}${h.holidayDate.slice(4)}`;
        if (!targetDates.includes(recurringInYear)) {
          targetDates.push(recurringInYear);
        }
      }
      for (const dt of targetDates) {
        const list = map.get(dt) ?? [];
        list.push(h.name);
        map.set(dt, list);
      }
    }
    return map;
  }, [holidays, year]);

  // Build 42-cell (6-week) Monday-first calendar grid
  const cells = React.useMemo(() => {
    const firstOfMonth = new Date(Date.UTC(year, month, 1));
    const jsDay = firstOfMonth.getUTCDay(); // 0=Sun..6=Sat
    const mondayOffset = (jsDay + 6) % 7; // Mon=0..Sun=6
    const startMs = firstOfMonth.getTime() - mondayOffset * 86_400_000;

    return Array.from({ length: 42 }, (_, idx) => {
      const d = new Date(startMs + idx * 86_400_000);
      const cellYear = d.getUTCFullYear();
      const cellMonth = d.getUTCMonth();
      const cellDay = d.getUTCDate();
      const iso = formatIso(cellYear, cellMonth, cellDay);
      const dayOfWeek = d.getUTCDay();
      const inCurrentMonth = cellMonth === month;
      const isNonWorking = !workingDaySet.has(dayOfWeek);
      const dayHolidays = holidayByDate.get(iso) ?? [];
      const dayEvents = filteredEvents.filter(
        (ev) => ev.startDate <= iso && ev.endDate >= iso,
      );

      return {
        iso,
        dayNumber: cellDay,
        inCurrentMonth,
        isToday: iso === todayIso,
        isNonWorking,
        holidays: dayHolidays,
        events: dayEvents,
      };
    });
  }, [year, month, workingDaySet, holidayByDate, filteredEvents, todayIso]);

  const selectedCell = React.useMemo(() => {
    const found = cells.find((c) => c.iso === selectedDate);
    if (found) return found;
    return {
      iso: selectedDate,
      holidays: holidayByDate.get(selectedDate) ?? [],
      events: filteredEvents.filter(
        (ev) => ev.startDate <= selectedDate && ev.endDate >= selectedDate,
      ),
    };
  }, [cells, selectedDate, holidayByDate, filteredEvents]);

  function goPrevMonth() {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
  }

  function goToday() {
    const now = new Date();
    setYear(now.getUTCFullYear());
    setMonth(now.getUTCMonth());
    setSelectedDate(now.toISOString().slice(0, 10));
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_300px]">
      <div className="overflow-hidden rounded-[8px] border border-border bg-surface">
        {/* Calendar Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon-sm"
              onClick={goPrevMonth}
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              onClick={goNextMonth}
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <h2 className="ml-1 text-sm font-semibold text-foreground tabular-nums">
              {MONTH_NAMES[month]} {year}
            </h2>
            <Button variant="ghost" size="sm" onClick={goToday}>
              Today
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <StatusIndicator tone="success" label="Approved" />
              <StatusIndicator tone="warning" label="Pending" />
              <StatusIndicator tone="accent" label="Holiday" />
            </div>
            <div className="w-44">
              <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="All departments" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All departments</SelectItem>
                  {departments.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 border-b border-border bg-subtle">
          {WEEKDAY_LABELS.map((label) => (
            <div
              key={label}
              className="border-r border-border px-2.5 py-2 text-xs font-medium text-muted-foreground last:border-r-0"
            >
              {label}
            </div>
          ))}
        </div>

        {/* 6x7 Date Grid */}
        <div className="grid grid-cols-7 divide-x divide-y divide-border">
          {cells.map((cell) => {
            const isSelected = cell.iso === selectedDate;
            const visibleEvents = cell.events.slice(0, 2);
            const overflowCount = cell.events.length - visibleEvents.length;

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => setSelectedDate(cell.iso)}
                className={cn(
                  "flex min-h-[104px] flex-col items-stretch p-2 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent",
                  cell.isNonWorking && "bg-subtle/60",
                  !cell.inCurrentMonth && "opacity-45",
                  isSelected && "bg-subtle ring-1 ring-inset ring-accent",
                  !isSelected && "hover:bg-subtle/80",
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      "inline-flex h-6 min-w-6 items-center justify-center rounded-[4px] px-1 tabular-nums text-xs font-medium",
                      cell.isToday
                        ? "border border-accent bg-accent text-accent-foreground"
                        : "text-foreground",
                    )}
                  >
                    {cell.dayNumber}
                  </span>
                  {cell.events.length > 0 ? (
                    <span className="tabular-nums text-[10px] font-medium text-muted-foreground">
                      {cell.events.length} out
                    </span>
                  ) : null}
                </div>

                <div className="mt-1.5 flex flex-col gap-1">
                  {cell.holidays.slice(0, 1).map((hName) => (
                    <div
                      key={hName}
                      className="truncate rounded-[4px] border border-accent/40 bg-surface px-1.5 py-0.5 text-[11px] font-medium text-accent"
                      title={hName}
                    >
                      {hName}
                    </div>
                  ))}
                  {visibleEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center gap-1 truncate rounded-[4px] border border-border bg-surface px-1.5 py-0.5 text-[11px] text-foreground"
                      title={`${ev.employeeName} — ${ev.leaveTypeName} (${ev.status})`}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "inline-block h-1.5 w-1.5 shrink-0 rounded-[1px]",
                          ev.status === "approved" ? "bg-success" : "bg-warning",
                        )}
                      />
                      <span className="truncate">{ev.employeeName}</span>
                    </div>
                  ))}
                  {overflowCount > 0 ? (
                    <span className="px-1 tabular-nums text-[10px] font-medium text-muted-foreground">
                      +{overflowCount} more
                    </span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Detail Panel */}
      <aside className="rounded-[8px] border border-border bg-surface p-4">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <CalendarIcon className="h-4 w-4 text-muted-foreground" />
          <div>
            <h3 className="text-sm font-semibold text-foreground tabular-nums">
              {selectedCell.iso}
            </h3>
            <p className="text-xs text-muted-foreground">
              {selectedCell.events.length}{" "}
              {selectedCell.events.length === 1 ? "team member" : "team members"} scheduled out
            </p>
          </div>
        </div>

        <div className="mt-3 space-y-3">
          {selectedCell.holidays.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Public holiday</p>
              {selectedCell.holidays.map((name) => (
                <div
                  key={name}
                  className="rounded-[6px] border border-accent/40 bg-subtle px-2.5 py-2 text-xs font-medium text-foreground"
                >
                  {name}
                </div>
              ))}
            </div>
          ) : null}

          {selectedCell.events.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No approved or pending leave on this date.
            </p>
          ) : (
            <div className="divide-y divide-border rounded-[6px] border border-border">
              {selectedCell.events.map((ev) => (
                <div key={ev.id} className="flex items-start gap-2.5 p-2.5">
                  <AvatarSquare name={ev.employeeName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-foreground">
                      {ev.employeeName}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {ev.leaveTypeName}
                      {ev.departmentName ? ` · ${ev.departmentName}` : ""}
                    </p>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="tabular-nums text-[11px] text-muted-foreground">
                        {ev.startDate} to {ev.endDate}
                      </span>
                      <StatusIndicator
                        tone={ev.status === "approved" ? "success" : "warning"}
                        label={ev.status === "approved" ? "Approved" : "Pending"}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
