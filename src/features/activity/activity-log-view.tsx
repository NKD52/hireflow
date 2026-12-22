"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, Clock, Filter, Search } from "lucide-react";
import { AvatarSquare } from "@/components/shared/avatar-square";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusIndicator } from "@/components/shared/status-indicator";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { OrgRole } from "@/types/domain";
import type {
  ActivityLogEntry,
  ActivityLogResponse,
} from "@/services/activity.service";

interface ActivityLogViewProps {
  initialData: ActivityLogResponse;
  role: OrgRole;
}

function formatDiffEntries(
  prev: Record<string, unknown> | null,
  next: Record<string, unknown> | null,
): Array<{ field: string; before: string; after: string }> {
  const keys = new Set<string>([
    ...Object.keys(prev ?? {}),
    ...Object.keys(next ?? {}),
  ]);
  const rows: Array<{ field: string; before: string; after: string }> = [];
  for (const key of keys) {
    const beforeVal = prev?.[key];
    const afterVal = next?.[key];
    const beforeStr =
      beforeVal === undefined || beforeVal === null
        ? "—"
        : typeof beforeVal === "object"
          ? JSON.stringify(beforeVal)
          : String(beforeVal);
    const afterStr =
      afterVal === undefined || afterVal === null
        ? "—"
        : typeof afterVal === "object"
          ? JSON.stringify(afterVal)
          : String(afterVal);
    rows.push({ field: key, before: beforeStr, after: afterStr });
  }
  return rows;
}

export function ActivityLogView({ initialData, role }: ActivityLogViewProps) {
  const [data, setData] = React.useState<ActivityLogResponse>(initialData);
  const [actor, setActor] = React.useState("");
  const [action, setAction] = React.useState("all");
  const [entityType, setEntityType] = React.useState("all");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(false);

  const fetchLogs = React.useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("pageSize", "30");
      if (actor.trim()) params.set("actor", actor.trim());
      if (action !== "all") params.set("action", action);
      if (entityType !== "all") params.set("entityType", entityType);
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);

      const res = await fetch(`/api/activity?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const fresh = (await res.json()) as ActivityLogResponse;
        setData(fresh);
      }
    } finally {
      setLoading(false);
    }
  }, [actor, action, entityType, dateFrom, dateTo, page]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void fetchLogs();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchLogs]);

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Activity & Audit Log
          </h1>
          <p className="text-sm text-muted-foreground">
            Append-only workspace trail of onboarding transitions, document
            reviews, and configuration updates.
          </p>
        </div>

        <StatusIndicator
          tone={role === "admin" ? "accent" : "neutral"}
          label={
            role === "admin"
              ? "Full organization scope"
              : "Operational HR scope"
          }
          variant="tag"
        />
      </div>

      {/* Server-side filter bar */}
      <div className="grid grid-cols-1 gap-2.5 rounded-[8px] border border-border bg-surface p-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={actor}
            onChange={(e) => {
              setPage(1);
              setActor(e.target.value);
            }}
            placeholder="Filter by actor..."
            className="pl-8"
          />
        </div>

        <select
          aria-label="Filter by action"
          value={action}
          onChange={(e) => {
            setPage(1);
            setAction(e.target.value);
          }}
          className="flex h-9 w-full rounded-[6px] border border-border bg-surface px-3 text-sm text-foreground"
        >
          <option value="all">All actions</option>
          {data.availableActions.map((act) => (
            <option key={act} value={act}>
              {act.replaceAll("_", " ")}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by entity type"
          value={entityType}
          onChange={(e) => {
            setPage(1);
            setEntityType(e.target.value);
          }}
          className="flex h-9 w-full rounded-[6px] border border-border bg-surface px-3 text-sm text-foreground"
        >
          <option value="all">All entity types</option>
          {data.availableEntityTypes.map((et) => (
            <option key={et} value={et}>
              {et.replaceAll("_", " ")}
            </option>
          ))}
        </select>

        <Input
          type="date"
          aria-label="Date from"
          value={dateFrom}
          onChange={(e) => {
            setPage(1);
            setDateFrom(e.target.value);
          }}
        />

        <Input
          type="date"
          aria-label="Date to"
          value={dateTo}
          onChange={(e) => {
            setPage(1);
            setDateTo(e.target.value);
          }}
        />
      </div>

      {/* Results list */}
      {data.items.length === 0 ? (
        <EmptyState
          icon={<Filter />}
          title="No matching audit events"
          description="Try broadening your date range or clearing filters."
        />
      ) : (
        <div className="space-y-2.5">
          {data.items.map((entry: ActivityLogEntry) => {
            const diffs = formatDiffEntries(
              entry.previousValues,
              entry.updatedValues,
            );
            return (
              <div
                key={entry.id}
                className="rounded-[8px] border border-border bg-surface p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <AvatarSquare
                      name={entry.actorName ?? "System"}
                      size="sm"
                    />
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        <span>{entry.actorName ?? "System"}</span>{" "}
                        <span className="font-normal text-muted-foreground">
                          performed
                        </span>{" "}
                        <span className="font-mono text-xs text-foreground">
                          {entry.action}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Entity:{" "}
                        <span className="font-medium text-foreground">
                          {entry.entityType}
                        </span>
                        {entry.entityId ? (
                          <span className="ml-1.5 font-mono-tabular text-[11px]">
                            ({entry.entityId.slice(0, 8)})
                          </span>
                        ) : null}
                      </p>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1 font-mono-tabular text-xs text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" />
                    {new Date(entry.createdAt).toLocaleString()}
                  </span>
                </div>

                {diffs.length > 0 ? (
                  <div className="overflow-x-auto rounded-[6px] border border-border bg-subtle/60">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-border text-muted-foreground">
                          <th className="px-3 py-1.5 font-medium">Field</th>
                          <th className="px-3 py-1.5 font-medium">Before</th>
                          <th className="px-3 py-1.5 font-medium">After</th>
                        </tr>
                      </thead>
                      <tbody>
                        {diffs.map((row) => (
                          <tr
                            key={row.field}
                            className="border-b border-border last:border-b-0"
                          >
                            <td className="px-3 py-1.5 font-mono text-[11px] text-foreground">
                              {row.field}
                            </td>
                            <td className="px-3 py-1.5 text-muted-foreground">
                              {row.before}
                            </td>
                            <td className="px-3 py-1.5 font-medium text-foreground">
                              {row.after}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
        <span className="tabular-nums">
          Showing {data.items.length} of {data.total} events
          {loading ? " · Refreshing..." : ""}
        </span>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft className="mr-1 h-3.5 w-3.5" />
            Previous
          </Button>
          <span className="font-mono-tabular text-foreground">
            Page {page} / {totalPages}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
            <ChevronRight className="ml-1 h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
