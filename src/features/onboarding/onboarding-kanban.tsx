"use client";

import * as React from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { Calendar, FileWarning, GripVertical, UserCheck } from "lucide-react";
import { AvatarSquare } from "@/components/shared/avatar-square";
import { StatusIndicator } from "@/components/shared/status-indicator";
import { cn } from "@/lib/utils/cn";
import {
  ONBOARDING_STAGES,
  ONBOARDING_STAGE_LABELS,
  type OnboardingStage,
} from "@/types/domain";
import type { OnboardingListItem } from "@/services/onboarding.service";

interface OnboardingKanbanProps {
  items: OnboardingListItem[];
  canDrag: boolean;
  onSelect: (item: OnboardingListItem) => void;
  onTransition: (item: OnboardingListItem, targetStage: OnboardingStage) => void;
}

function formatShortDate(dateStr: string | null): string {
  if (!dateStr) return "Unscheduled";
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function KanbanCardContent({
  item,
  canDrag,
  isOverlay = false,
}: {
  item: OnboardingListItem;
  canDrag: boolean;
  isOverlay?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-[8px] border border-border bg-surface p-3 text-left transition-colors",
        isOverlay
          ? "border-accent bg-surface shadow-sm"
          : "hover:border-foreground/25",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <AvatarSquare name={item.employeeName} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">
              {item.employeeName}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {item.positionTitle ?? "Unassigned role"}
            </p>
          </div>
        </div>
        {canDrag ? (
          <GripVertical
            aria-hidden="true"
            className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60"
          />
        ) : null}
      </div>

      <div className="mt-3 space-y-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Calendar className="h-3 w-3" />
            {formatShortDate(item.joiningDate)}
          </span>
          <span className="font-mono-tabular text-xs font-medium text-foreground">
            {item.progressPercentage}%
          </span>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-subtle">
          <div
            className={cn(
              "h-full transition-all",
              item.currentStage === "completed"
                ? "bg-success"
                : item.isOverdue
                  ? "bg-error"
                  : "bg-accent",
            )}
            style={{ width: `${item.progressPercentage}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
          {item.missingDocumentCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-[4px] border border-border bg-subtle px-1.5 py-0.5 text-[11px] font-medium text-foreground tabular-nums">
              <FileWarning className="h-3 w-3 text-warning" />
              {item.missingDocumentCount} missing
            </span>
          ) : (
            <StatusIndicator tone="success" label="Docs ready" />
          )}

          {item.isOverdue ? (
            <StatusIndicator tone="error" label="Overdue" variant="tag" />
          ) : null}
        </div>

        <div className="flex items-center justify-between border-t border-border pt-2 text-[11px] text-muted-foreground">
          <span className="inline-flex min-w-0 items-center gap-1 truncate">
            <UserCheck className="h-3 w-3 shrink-0" />
            <span className="truncate">
              {item.assignedHrName ?? "Unassigned HR"}
            </span>
          </span>
          <span className="font-mono-tabular shrink-0">{item.employeeCode}</span>
        </div>
      </div>
    </div>
  );
}

function DraggableCard({
  item,
  canDrag,
  onSelect,
}: {
  item: OnboardingListItem;
  canDrag: boolean;
  onSelect: (item: OnboardingListItem) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: item.id,
      disabled: !canDrag,
      data: { item },
    });

  const style: React.CSSProperties | undefined = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => onSelect(item)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(item);
        }
      }}
      className={cn(
        "cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-[8px]",
        isDragging && "opacity-40",
      )}
    >
      <KanbanCardContent item={item} canDrag={canDrag} />
    </div>
  );
}

function KanbanColumn({
  stage,
  items,
  canDrag,
  onSelect,
}: {
  stage: OnboardingStage;
  items: OnboardingListItem[];
  canDrag: boolean;
  onSelect: (item: OnboardingListItem) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex w-[276px] shrink-0 flex-col rounded-[8px] border border-border bg-subtle/60 transition-colors",
        isOver && "border-accent bg-subtle",
      )}
    >
      <div className="flex items-center justify-between border-b border-border bg-surface px-3 py-2.5 rounded-t-[8px]">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={cn(
              "h-1.5 w-1.5 shrink-0 rounded-[1px]",
              stage === "completed"
                ? "bg-success"
                : stage === "documents_pending"
                  ? "bg-warning"
                  : "bg-accent",
            )}
          />
          <h3 className="truncate text-xs font-semibold text-foreground">
            {ONBOARDING_STAGE_LABELS[stage]}
          </h3>
        </div>
        <span className="rounded-[4px] border border-border bg-subtle px-1.5 py-0.5 font-mono-tabular text-[11px] font-medium text-muted-foreground">
          {items.length}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-2.5 p-2.5 min-h-[240px]">
        {items.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-[6px] border border-dashed border-border px-3 py-8 text-center text-xs text-muted-foreground">
            No candidates in this stage
          </div>
        ) : (
          items.map((item) => (
            <DraggableCard
              key={item.id}
              item={item}
              canDrag={canDrag}
              onSelect={onSelect}
            />
          ))
        )}
      </div>
    </div>
  );
}

export function OnboardingKanban({
  items,
  canDrag,
  onSelect,
  onTransition,
}: OnboardingKanbanProps) {
  const [activeId, setActiveId] = React.useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor),
  );

  const grouped = React.useMemo(() => {
    const map = new Map<OnboardingStage, OnboardingListItem[]>();
    for (const stage of ONBOARDING_STAGES) {
      map.set(stage, []);
    }
    for (const item of items) {
      const list = map.get(item.currentStage);
      if (list) list.push(item);
    }
    return map;
  }, [items]);

  const activeItem = React.useMemo(
    () => items.find((i) => i.id === activeId) ?? null,
    [items, activeId],
  );

  function handleDragStart(event: DragStartEvent) {
    setActiveId(String(event.active.id));
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const { active, over } = event;
    if (!over) return;
    const targetStage = String(over.id) as OnboardingStage;
    if (!ONBOARDING_STAGES.includes(targetStage)) return;
    const item = items.find((i) => i.id === String(active.id));
    if (!item || item.currentStage === targetStage) return;
    onTransition(item, targetStage);
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="overflow-x-auto pb-3">
        <div className="flex gap-3 min-w-max">
          {ONBOARDING_STAGES.map((stage) => (
            <KanbanColumn
              key={stage}
              stage={stage}
              items={grouped.get(stage) ?? []}
              canDrag={canDrag}
              onSelect={onSelect}
            />
          ))}
        </div>
      </div>

      <DragOverlay>
        {activeItem ? (
          <div className="w-[260px]">
            <KanbanCardContent item={activeItem} canDrag={canDrag} isOverlay />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
