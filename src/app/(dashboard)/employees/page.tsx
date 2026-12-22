import { redirect } from "next/navigation";
import { EmployeesTable } from "@/features/employees/employees-table";
import { ApiError, requireSessionContext } from "@/lib/permissions/guards";
import { parseEmployeeListParams } from "@/lib/validations/employee";
import {
  getEmployeeFormOptions,
  listEmployees,
} from "@/services/employee.service";

export const dynamic = "force-dynamic";

interface EmployeesPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function EmployeesPage({
  searchParams,
}: EmployeesPageProps) {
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

  if (session.role === "employee") {
    if (session.employeeId) {
      redirect(`/employees/${session.employeeId}`);
    }
    redirect("/dashboard");
  }

  const rawParams = await searchParams;
  const hasExplicitFilterParams = Boolean(
    rawParams.search ||
      rawParams.departmentId ||
      rawParams.status ||
      rawParams.employmentType ||
      rawParams.showArchived ||
      rawParams.pageSize,
  );

  const options = await getEmployeeFormOptions(session);

  const mergedParamsRecord: Record<string, string | string[] | undefined> = {
    ...rawParams,
  };

  if (!hasExplicitFilterParams && options.savedFilterPreferences) {
    const prefs = options.savedFilterPreferences;
    if (typeof prefs.departmentId === "string" && prefs.departmentId) {
      mergedParamsRecord.departmentId = prefs.departmentId;
    }
    if (typeof prefs.status === "string" && prefs.status) {
      mergedParamsRecord.status = prefs.status;
    }
    if (typeof prefs.employmentType === "string" && prefs.employmentType) {
      mergedParamsRecord.employmentType = prefs.employmentType;
    }
    if (prefs.showArchived === true) {
      mergedParamsRecord.showArchived = "true";
    }
    if (typeof prefs.pageSize === "number") {
      mergedParamsRecord.pageSize = String(prefs.pageSize);
    }
  }

  const parsed = parseEmployeeListParams(mergedParamsRecord);
  const initialData = await listEmployees(session, parsed);

  const actionParam = Array.isArray(rawParams.action)
    ? rawParams.action[0]
    : rawParams.action;

  return (
    <EmployeesTable
      initialData={initialData}
      options={options}
      role={session.role}
      initialParams={{
        page: parsed.page,
        pageSize: parsed.pageSize,
        search: parsed.search,
        departmentId: parsed.departmentId ?? "",
        status: parsed.status ?? "",
        employmentType: parsed.employmentType ?? "",
        showArchived: parsed.showArchived,
        sortBy: parsed.sortBy,
        sortDir: parsed.sortDir,
      }}
      openNewWizardInitially={actionParam === "new"}
    />
  );
}
