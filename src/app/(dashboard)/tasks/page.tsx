import { requireSessionContext } from "@/lib/permissions/guards";
import { listTasks } from "@/services/task.service";
import { TasksView } from "@/features/tasks/tasks-view";

export const dynamic = "force-dynamic";

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string }>;
}) {
  const ctx = await requireSessionContext();
  const [data, params] = await Promise.all([listTasks(ctx), searchParams]);

  return (
    <TasksView
      initialData={data}
      role={ctx.role}
      initialAction={params.action ?? null}
    />
  );
}
