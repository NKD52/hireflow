import { NextResponse } from "next/server";
import { handleApiError, requireRole } from "@/lib/permissions/guards";
import { parseEmployeeListParams } from "@/lib/validations/employee";
import { exportEmployeesCsv } from "@/services/employee.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireRole(["admin", "hr_manager"]);
    const url = new URL(request.url);
    const params = parseEmployeeListParams(url.searchParams);
    const csv = await exportEmployeesCsv(ctx, params);

    const dateStamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="hireflow-employees-${dateStamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
