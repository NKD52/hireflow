import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import {
  buildDashboardReportCsv,
  getDashboardData,
  parseDashboardRange,
} from "@/services/dashboard.service";

export async function GET(request: NextRequest) {
  try {
    const session = await requireSessionContext();
    const { searchParams } = new URL(request.url);
    const range = parseDashboardRange(searchParams.get("range"));
    const format = searchParams.get("format");

    const data = await getDashboardData(session, range);

    if (format === "csv") {
      const csv = buildDashboardReportCsv(data, session.orgName);
      const dateStamp = new Date().toISOString().slice(0, 10);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="hireflow-overview-${range}-${dateStamp}.csv"`,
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
