"use client";

import * as React from "react";
import { ArrowRight } from "lucide-react";
import { AvatarSquare } from "@/components/shared/avatar-square";
import { StatusIndicator, type StatusTone } from "@/components/shared/status-indicator";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils/cn";
import {
  ONBOARDING_STAGES,
  ONBOARDING_STAGE_LABELS,
  type OnboardingStage,
} from "@/types/domain";
import type { OnboardingListItem } from "@/services/onboarding.service";

interface OnboardingTableProps {
  items: OnboardingListItem[];
  stageCounts: Record<OnboardingStage, number>;
  activeStage: OnboardingStage | "all";
  onStageChange: (stage: OnboardingStage | "all") => void;
  onSelect: (item: OnboardingListItem) => void;
}

function getStageTone(stage: OnboardingStage): StatusTone {
  if (stage === "completed") return "success";
  if (stage === "documents_pending") return "warning";
  if (stage === "ready_to_join" || stage === "verification_complete") return "accent";
  return "neutral";
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "—";
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function OnboardingTable({
  items,
  stageCounts,
  activeStage,
  onStageChange,
  onSelect,
}: OnboardingTableProps) {
  const totalCount = Object.values(stageCounts).reduce((a, b) => a + b, 0);

  const visibleItems = React.useMemo(
    () =>
      activeStage === "all"
        ? items
        : items.filter((item) => item.currentStage === activeStage),
    [items, activeStage],
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => onStageChange("all")}
          className={cn(
            "inline-flex shrink-0 items-center gap-2 rounded-[6px] border px-2.5 py-1.5 text-xs font-medium transition-colors",
            activeStage === "all"
              ? "border-accent bg-surface text-foreground"
              : "border-border bg-subtle text-muted-foreground hover:text-foreground",
          )}
        >
          <span>All stages</span>
          <span className="font-mono-tabular text-[11px]">{totalCount}</span>
        </button>

        {ONBOARDING_STAGES.map((stage) => (
          <button
            key={stage}
            type="button"
            onClick={() => onStageChange(stage)}
            className={cn(
              "inline-flex shrink-0 items-center gap-2 rounded-[6px] border px-2.5 py-1.5 text-xs font-medium transition-colors",
              activeStage === stage
                ? "border-accent bg-surface text-foreground"
                : "border-border bg-subtle text-muted-foreground hover:text-foreground",
            )}
          >
            <span>{ONBOARDING_STAGE_LABELS[stage]}</span>
            <span className="font-mono-tabular text-[11px]">
              {stageCounts[stage] ?? 0}
            </span>
          </button>
        ))}
      </div>

      {visibleItems.length === 0 ? (
        <EmptyState
          title="No onboarding records match"
          description="Try switching stage tabs or clearing your search filters."
        />
      ) : (
        <div className="overflow-hidden rounded-[8px] border border-border bg-surface">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Stage</TableHead>
                <TableHead>Joining Date</TableHead>
                <TableHead>Progress</TableHead>
                <TableHead>Documents</TableHead>
                <TableHead>Assigned HR</TableHead>
                <TableHead className="text-right">Workspace</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleItems.map((item) => (
                <TableRow
                  key={item.id}
                  className="cursor-pointer"
                  onClick={() => onSelect(item)}
                >
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <AvatarSquare name={item.employeeName} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-foreground">
                            {item.employeeName}
                          </span>
                          {item.isOverdue ? (
                            <StatusIndicator
                              tone="error"
                              label="Overdue"
                              variant="tag"
                            />
                          ) : null}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {item.positionTitle ?? "No position"} ·{" "}
                          <span className="font-mono-tabular">
                            {item.employeeCode}
                          </span>
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <StatusIndicator
                      tone={getStageTone(item.currentStage)}
                      label={ONBOARDING_STAGE_LABELS[item.currentStage]}
                      variant="tag"
                    />
                  </TableCell>
                  <TableCell className="tabular-nums text-xs text-muted-foreground">
                    {formatDate(item.joiningDate)}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-20 overflow-hidden rounded-[2px] bg-subtle">
                        <div
                          className={cn(
                            "h-full",
                            item.currentStage === "completed"
                              ? "bg-success"
                              : item.isOverdue
                                ? "bg-error"
                                : "bg-accent",
                          )}
                          style={{ width: `${item.progressPercentage}%` }}
                        />
                      </div>
                      <span className="font-mono-tabular text-xs text-foreground">
                        {item.progressPercentage}%
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="tabular-nums text-xs">
                    {item.approvedDocumentCount}/{item.requiredDocumentCount}{" "}
                    approved
                    {item.missingDocumentCount > 0 ? (
                      <span className="ml-1.5 text-warning">
                        ({item.missingDocumentCount} missing)
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {item.assignedHrName ?? "Unassigned"}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelect(item);
                      }}
                    >
                      Open
                      <ArrowRight className="ml-1 h-3.5 w-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
