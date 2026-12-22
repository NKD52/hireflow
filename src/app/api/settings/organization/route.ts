import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSessionContext } from "@/lib/permissions/guards";
import { organizationSettingsPatchSchema } from "@/lib/validations/settings";
import {
  getSettingsOverview,
  updateOrganizationSettings,
  updateProfileSettings,
} from "@/services/settings.service";

export async function GET() {
  try {
    const ctx = await requireSessionContext();
    const data = await getSettingsOverview(ctx);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireSessionContext();
    const body = await request.json();
    const parsed = organizationSettingsPatchSchema.parse(body);

    if (parsed.scope === "profile") {
      const profile = await updateProfileSettings(
        ctx,
        parsed.fullName ?? parsed.name ?? ctx.userName ?? "User",
      );
      return NextResponse.json({ profile });
    }

    const organization = await updateOrganizationSettings(ctx, {
      name: parsed.name,
      timezone: parsed.timezone,
      dateFormat: parsed.dateFormat,
      expiryWarningDays: parsed.expiryWarningDays,
    });
    return NextResponse.json({ organization });
  } catch (err) {
    return handleApiError(err);
  }
}
