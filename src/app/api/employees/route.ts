import { NextResponse } from "next/server";
import {
  handleApiError,
  requireRole,
  requireSessionContext,
} from "@/lib/permissions/guards";
import {
  createEmployeeSchema,
  directoryFilterPreferencesSchema,
  parseEmployeeListParams,
} from "@/lib/validations/employee";
import {
  createEmployee,
  getEmployeeFormOptions,
  listEmployees,
  saveDirectoryFilterPreferences,
} from "@/services/employee.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireSessionContext();
    const url = new URL(request.url);
    const includeOptions = url.searchParams.get("includeOptions") === "true";
    const params = parseEmployeeListParams(url.searchParams);

    const [listResult, options] = await Promise.all([
      listEmployees(ctx, params),
      includeOptions ? getEmployeeFormOptions(ctx) : Promise.resolve(undefined),
    ]);

    return NextResponse.json({
      ...listResult,
      ...(options ? { options } : {}),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireRole(["admin", "hr_manager"]);
    const body = await request.json();
    const parsed = createEmployeeSchema.parse(body);
    const result = await createEmployee(ctx, parsed);

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireRole(["admin", "hr_manager"]);
    const body = await request.json();
    const parsed = directoryFilterPreferencesSchema.parse(body);
    const result = await saveDirectoryFilterPreferences(ctx, parsed);

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
