import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { readSession } from "@/lib/auth";
import { createTrainerCentralState, trainerCentralStartUrl } from "@/lib/trainercentral";

export async function GET(request: Request) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  if (user.role !== "admin") return NextResponse.redirect(new URL("/dashboard", request.url));
  try {
    const state = createTrainerCentralState();
    const callbackUrl = process.env.TRAINERCENTRAL_REDIRECT_URI ?? new URL("/api/trainercentral/callback", request.url).toString();
    const response = NextResponse.redirect(trainerCentralStartUrl(state, callbackUrl));
    response.cookies.set("ww_trainercentral_state", state, { httpOnly: true, sameSite: "lax", secure: request.url.startsWith("https:"), maxAge: 600, path: "/" });
    return response;
  } catch (error) {
    return NextResponse.redirect(new URL(`/dashboard?trainerCentralError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to start TrainerCentral connection.")}`, request.url));
  }
}
