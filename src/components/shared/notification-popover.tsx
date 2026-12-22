"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils/cn";
import { formatRelativeDate } from "@/lib/utils/dates";
import type {
  NotificationItem,
  NotificationListResult,
} from "@/services/notification.service";

async function fetchNotifications(): Promise<NotificationListResult> {
  const res = await fetch("/api/notifications", { cache: "no-store" });
  if (!res.ok) {
    throw new Error("Unable to load notifications");
  }
  return res.json();
}

function resolveNotificationHref(item: NotificationItem): string {
  const entityType = item.entityType?.toLowerCase();
  if (entityType === "employee" && item.entityId) {
    return `/employees/${item.entityId}`;
  }
  if (entityType === "onboarding" || entityType === "onboarding_record") {
    return "/onboarding";
  }
  if (entityType === "document" || entityType === "employee_document") {
    return "/documents";
  }
  if (entityType === "task") {
    return "/onboarding";
  }
  if (entityType === "leave_request") {
    return "/employees";
  }
  return "/dashboard";
}

export interface NotificationPopoverProps {
  orgId: string;
}

export function NotificationPopover({ orgId }: NotificationPopoverProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = React.useState(false);

  const queryKey = React.useMemo(() => ["notifications", orgId], [orgId]);

  const { data, isLoading } = useQuery<NotificationListResult>({
    queryKey,
    queryFn: fetchNotifications,
    staleTime: 30_000,
  });

  // Supabase Realtime subscription scoped to organization_id
  React.useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`notifications:${orgId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `organization_id=eq.${orgId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [orgId, queryClient, queryKey]);

  const markReadMutation = useMutation({
    mutationFn: async (notificationId: string) => {
      const res = await fetch(`/api/notifications/${notificationId}/read`, {
        method: "POST",
      });
      if (!res.ok) {
        throw new Error("Failed to mark notification as read");
      }
      return res.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/notifications/read-all", {
        method: "POST",
      });
      if (!res.ok) {
        throw new Error("Failed to mark all notifications as read");
      }
      return res.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey });
      toast.success("All notifications marked as read");
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Unable to update notifications",
      );
    },
  });

  const items = data?.items ?? [];
  const unreadCount = data?.unreadCount ?? 0;

  function handleSelectNotification(item: NotificationItem) {
    if (!item.readAt) {
      markReadMutation.mutate(item.id);
    }
    setOpen(false);
    router.push(resolveNotificationHref(item));
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={
            unreadCount > 0
              ? `Notifications (${unreadCount} unread)`
              : "Notifications"
          }
          className="relative text-muted-foreground hover:text-foreground"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 ? (
            <span
              aria-hidden="true"
              className="tabular-nums absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-[4px] bg-accent px-1 text-[10px] font-semibold leading-none text-accent-foreground"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-80 p-0 sm:w-96">
        <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold text-foreground">
              Notifications
            </h2>
            {unreadCount > 0 ? (
              <span className="tabular-nums rounded-[4px] border border-border bg-subtle px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                {unreadCount} unread
              </span>
            ) : null}
          </div>

          {unreadCount > 0 ? (
            <button
              type="button"
              disabled={markAllReadMutation.isPending}
              onClick={() => markAllReadMutation.mutate()}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50 cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>Mark all as read</span>
            </button>
          ) : null}
        </div>

        <div className="max-h-80 divide-y divide-border overflow-y-auto">
          {isLoading ? (
            <div className="px-4 py-8 text-center text-xs text-muted-foreground">
              Loading notifications...
            </div>
          ) : items.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-muted-foreground">
              You are all caught up.
            </div>
          ) : (
            items.map((item) => {
              const isUnread = item.readAt === null;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNotification(item)}
                  className={cn(
                    "flex w-full items-start gap-2.5 px-3.5 py-3 text-left transition-colors hover:bg-subtle cursor-pointer",
                    isUnread && "bg-subtle/50",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-[1px]",
                      isUnread ? "bg-accent" : "bg-transparent",
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-xs font-medium text-foreground">
                        {item.title}
                      </p>
                      <span className="tabular-nums shrink-0 text-[10px] text-muted-foreground">
                        {formatRelativeDate(item.createdAt)}
                      </span>
                    </div>
                    {item.body ? (
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                        {item.body}
                      </p>
                    ) : null}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
