import { ApiError } from "@/lib/permissions/guards";
import { createClient } from "@/lib/supabase/server";
import type { SessionContext } from "@/types/domain";

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string | null;
  entityType: string | null;
  entityId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListResult {
  items: NotificationItem[];
  unreadCount: number;
}

export async function listNotifications(
  session: SessionContext,
  limit = 30,
): Promise<NotificationListResult> {
  const supabase = await createClient();

  const [itemsRes, unreadRes] = await Promise.all([
    supabase
      .from("notifications")
      .select(
        "id, type, title, body, entity_type, entity_id, read_at, created_at",
      )
      .eq("organization_id", session.orgId)
      .eq("user_id", session.userId)
      .order("created_at", { ascending: false })
      .limit(limit),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", session.orgId)
      .eq("user_id", session.userId)
      .is("read_at", null),
  ]);

  if (itemsRes.error) {
    throw new ApiError(
      500,
      "NOTIFICATIONS_FETCH_FAILED",
      "Unable to load notifications",
    );
  }

  return {
    items: (itemsRes.data ?? []).map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      body: n.body,
      entityType: n.entity_type,
      entityId: n.entity_id,
      readAt: n.read_at,
      createdAt: n.created_at,
    })),
    unreadCount: unreadRes.count ?? 0,
  };
}

export async function markNotificationRead(
  session: SessionContext,
  notificationId: string,
): Promise<{ id: string; readAt: string }> {
  const supabase = await createClient();
  const readAt = new Date().toISOString();

  const { data, error } = await supabase
    .from("notifications")
    .update({ read_at: readAt })
    .eq("id", notificationId)
    .eq("organization_id", session.orgId)
    .eq("user_id", session.userId)
    .select("id, read_at")
    .maybeSingle();

  if (error) {
    throw new ApiError(
      500,
      "NOTIFICATION_UPDATE_FAILED",
      "Unable to mark notification as read",
    );
  }

  if (!data) {
    throw new ApiError(404, "NOT_FOUND", "Notification not found");
  }

  return {
    id: data.id,
    readAt: data.read_at ?? readAt,
  };
}

export async function markAllNotificationsRead(
  session: SessionContext,
): Promise<{ updatedAt: string }> {
  const supabase = await createClient();
  const nowIso = new Date().toISOString();

  const { error } = await supabase
    .from("notifications")
    .update({ read_at: nowIso })
    .eq("organization_id", session.orgId)
    .eq("user_id", session.userId)
    .is("read_at", null);

  if (error) {
    throw new ApiError(
      500,
      "NOTIFICATIONS_UPDATE_FAILED",
      "Unable to mark all notifications as read",
    );
  }

  return { updatedAt: nowIso };
}
