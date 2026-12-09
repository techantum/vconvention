import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { toErrorResponse } from "@/lib/utils/api";
import { getDashboardSnapshot } from "@/server/services/dashboard-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const snapshot = await getDashboardSnapshot(session.user.id);
    return NextResponse.json(
      { ok: true, data: snapshot },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
