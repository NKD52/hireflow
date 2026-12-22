"use client";

import * as React from "react";
import { toast } from "sonner";
import { Kanban, Search, Table as TableIcon, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OnboardingKanban } from "@/features/onboarding/onboarding-kanban";
import { OnboardingTable } from "@/features/onboarding/onboarding-table";
import { OnboardingWorkspaceDrawer } from "@/features/onboarding/onboarding-workspace-drawer";
import {
  ONBOARDING_STAGE_LABELS,
  type OnboardingStage,
  type OrgRole,
} from "@/types/domain";
import type {
  OnboardingListItem,
  OnboardingListResponse,
} from "@/services/onboarding.service";

interface OnboardingViewProps {
  initialData: OnboardingListResponse;
  role: OrgRole;
  initialOpenId?: string | null;
}

export function OnboardingView({
  initialData,
  role,
  initialOpenId = null,
}: OnboardingViewProps) {
  const [data, setData] = React.useState<OnboardingListResponse>(initialData);
  const [viewMode, setViewMode] = React.useState<"kanban" | "table">("kanban");
  const [search, setSearch] = React.useState("");
  const [overdueOnly, setOverdueOnly] = React.useState(false);
  const [activeStageTab, setActiveStageTab] = React.useState<
    OnboardingStage | "all"
  >("all");
  const [selectedId, setSelectedId] = React.useState<string | null>(
    initialOpenId,
  );

  const canDrag = role === "admin" || role === "hr_manager";

  const refresh = React.useCallback(async () => {
    const res = await fetch("/api/onboarding", { cache: "no-store" });
    if (res.ok) {
      const fresh = (await res.json()) as OnboardingListResponse;
      setData(fresh);
    }
  }, []);

  const filteredItems = React.useMemo(() => {
    const needle = search.trim().toLowerCase();
    return data.items.filter((item) => {
      if (overdueOnly && !item.isOverdue) return false;
      if (!needle) return true;
      return [
        item.employeeName,
        item.employeeCode,
        item.positionTitle ?? "",
        item.departmentName ?? "",
        item.assignedHrName ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [data.items, search, overdueOnly]);

  const filteredStageCounts = React.useMemo(() => {
    const counts = { ...data.stageCounts };
    for (const key of Object.keys(counts) as OnboardingStage[]) {
      counts[key] = 0;
    }
    for (const item of filteredItems) {
      counts[item.currentStage] = (counts[item.currentStage] ?? 0) + 1;
    }
    return counts;
  }, [data.stageCounts, filteredItems]);

  async function handleTransition(
    item: OnboardingListItem,
    targetStage: OnboardingStage,
  ) {
    if (!canDrag) {
      toast.error("Only Admin and HR Manager roles can move onboarding stages.");
      return;
    }

    const previousData = data;

    // Optimistic update
    setData((prev) => {
      const nextItems = prev.items.map((it) =>
        it.id === item.id ? { ...it, currentStage: targetStage } : it,
      );
      const nextCounts = { ...prev.stageCounts };
      nextCounts[item.currentStage] = Math.max(
        0,
        (nextCounts[item.currentStage] ?? 1) - 1,
      );
      nextCounts[targetStage] = (nextCounts[targetStage] ?? 0) + 1;
      return { ...prev, items: nextItems, stageCounts: nextCounts };
    });

    try {
      const res = await fetch(`/api/onboarding/${item.id}/transition`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetStage }),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) {
        // Rollback optimistic change and display exact missing-requirement error
        setData(previousData);
        toast.error(
          body?.error?.message ??
            `Cannot move ${item.employeeName} to ${ONBOARDING_STAGE_LABELS[targetStage]}`,
        );
        return;
      }

      toast.success(
        `${item.employeeName} moved to ${ONBOARDING_STAGE_LABELS[targetStage]}`,
      );
      await refresh();
    } catch {
      setData(previousData);
      toast.error("Network error while updating stage. Reverted change.");
    }
  }

  const overdueCount = React.useMemo(
    () => data.items.filter((i) => i.isOverdue).length,
    [data.items],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Onboarding Pipeline
          </h1>
          <p className="text-sm text-muted-foreground">
            Track new hires across all 8 compliance-gated onboarding stages.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-[6px] border border-border bg-subtle p-0.5">
            <Button
              type="button"
              size="sm"
              variant={viewMode === "kanban" ? "default" : "ghost"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setViewMode("kanban")}
            >
              <Kanban className="mr-1.5 h-3.5 w-3.5" />
              Kanban
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === "table" ? "default" : "ghost"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setViewMode("table")}
            >
              <TableIcon className="mr-1.5 h-3.5 w-3.5" />
              Table
            </Button>
          </div>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-border bg-surface p-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search candidate, code, role..."
              className="pl-8"
            />
          </div>

          <Button
            type="button"
            variant={overdueOnly ? "destructive" : "outline"}
            size="sm"
            onClick={() => setOverdueOnly((v) => !v)}
          >
            <AlertTriangle className="mr-1.5 h-3.5 w-3.5" />
            Overdue only
            <span className="ml-1.5 font-mono-tabular">({overdueCount})</span>
          </Button>
        </div>

        <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
          <span>
            Active records:{" "}
            <strong className="font-medium text-foreground">
              {filteredItems.length}
            </strong>
          </span>
          {canDrag ? (
            <span className="hidden md:inline">
              Drag cards across columns to test server stage gates
            </span>
          ) : null}
        </div>
      </div>

      {viewMode === "kanban" ? (
        <OnboardingKanban
          items={filteredItems}
          canDrag={canDrag}
          onSelect={(item) => setSelectedId(item.id)}
          onTransition={handleTransition}
        />
      ) : (
        <OnboardingTable
          items={filteredItems}
          stageCounts={filteredStageCounts}
          activeStage={activeStageTab}
          onStageChange={setActiveStageTab}
          onSelect={(item) => setSelectedId(item.id)}
        />
      )}

      <OnboardingWorkspaceDrawer
        onboardingId={selectedId}
        role={role}
        onClose={() => setSelectedId(null)}
        onMutated={refresh}
      />
    </div>
  );
}
