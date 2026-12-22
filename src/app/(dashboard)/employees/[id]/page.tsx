import { notFound, redirect } from "next/navigation";
import { EmployeeProfileView } from "@/features/employees/employee-profile-view";
import { ApiError, requireSessionContext } from "@/lib/permissions/guards";
import {
  getEmployeeFormOptions,
  getEmployeeProfile,
} from "@/services/employee.service";

export const dynamic = "force-dynamic";

interface EmployeeProfilePageProps {
  params: Promise<{ id: string }>;
}

export default async function EmployeeProfilePage({
  params,
}: EmployeeProfilePageProps) {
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

  const { id } = await params;

  if (session.role === "employee" && session.employeeId !== id) {
    if (session.employeeId) {
      redirect(`/employees/${session.employeeId}`);
    }
    redirect("/dashboard");
  }

  let profile;
  try {
    profile = await getEmployeeProfile(session, id);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      notFound();
    }
    if (err instanceof ApiError && err.status === 403) {
      redirect("/dashboard");
    }
    throw err;
  }

  const options = await getEmployeeFormOptions(session);

  return (
    <EmployeeProfileView
      profile={profile}
      options={options}
      role={session.role}
    />
  );
}
