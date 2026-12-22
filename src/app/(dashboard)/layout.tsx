import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { ApiError, requireSessionContext } from "@/lib/permissions/guards";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let session;
  try {
    session = await requireSessionContext();
  } catch (err) {
    if (
      err instanceof ApiError &&
      (err.status === 401 || err.status === 403)
    ) {
      redirect("/login");
    }
    throw err;
  }

  return <AppShell session={session}>{children}</AppShell>;
}
