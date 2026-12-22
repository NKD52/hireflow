import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import { searchWorkspace } from "@/services/search.service";

export async function GET(request: NextRequest) {
  try {
    const session = await requireSessionContext();
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q") ?? "";

    const results = await searchWorkspace(session, query);

    return NextResponse.json(results, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
