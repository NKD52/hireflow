import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireRole } from "@/lib/permissions/guards";
import {
  buildReportsCsv,
  getReportsData,
  parseReportFilters,
} from "@/services/reports.service";

export async function GET(request: NextRequest) {
  try {
    const session = await requireRole(["admin", "hr_manager"]);
    const { searchParams } = new URL(request.url);

    const filters = parseReportFilters({
      preset: searchParams.get("preset"),
      from: searchParams.get("from"),
      to: searchParams.get("to"),
      departmentId: searchParams.get("departmentId"),
      status: searchParams.get("status"),
    });

    const data = await getReportsData(session, filters);

    if (searchParams.get("format") === "csv") {
      const csv = buildReportsCsv(data, session.orgName);
      const dateStamp = new Date().toISOString().slice(0, 10);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="hireflow-reports-${dateStamp}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return NextResponse.json(data, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
