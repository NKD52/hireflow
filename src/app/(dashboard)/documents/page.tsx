import { Suspense } from "react";
import { requireSessionContext } from "@/lib/permissions/guards";
import { listDocuments } from "@/services/document.service";
import { DocumentsView } from "@/features/documents/documents-view";
import { Skeleton } from "@/components/ui/skeleton";

export const dynamic = "force-dynamic";

export default async function DocumentsPage() {
  const ctx = await requireSessionContext();
  const data = await listDocuments(ctx, { page: 1, pageSize: 50 });

  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <DocumentsView
        initialData={data}
        role={ctx.role}
        currentEmployeeId={ctx.employeeId}
      />
    </Suspense>
  );
}
