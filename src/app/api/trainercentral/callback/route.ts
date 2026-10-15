import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { finishTrainerCentralConnection } from "@/lib/trainercentral";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const savedState = (await cookies()).get("ww_trainercentral_state")?.value;
  const finish = (path: string) => {
    const response = NextResponse.redirect(new URL(path, request.url));
    response.cookies.delete("ww_trainercentral_state");
    return response;
  };
  if (!code || !state || !savedState || state !== savedState) return finish("/dashboard?trainerCentralError=verification");
  try {
    const callbackUrl = process.env.TRAINERCENTRAL_REDIRECT_URI ?? new URL("/api/trainercentral/callback", request.url).toString();
    await finishTrainerCentralConnection(code, callbackUrl);
    return finish("/dashboard?trainerCentral=connected");
  } catch (error) {
    return finish(`/dashboard?trainerCentralError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to connect TrainerCentral.")}`);
  }
}
