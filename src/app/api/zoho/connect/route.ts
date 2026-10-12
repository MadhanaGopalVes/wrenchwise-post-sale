import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { readSession } from "@/lib/auth";
import { createZohoState, zohoStartUrl } from "@/lib/zoho";

export async function GET() {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) return NextResponse.redirect(new URL("/login", process.env.ZOHO_REDIRECT_URI));
  try {
    const state = createZohoState();
    const response = NextResponse.redirect(zohoStartUrl(state));
    response.cookies.set("ww_zoho_state", state, { httpOnly: true, sameSite: "none", secure: true, maxAge: 600, path: "/" });
    response.cookies.set("ww_zoho_user", user.email, { httpOnly: true, sameSite: "none", secure: true, maxAge: 600, path: "/" });
    return response;
  } catch (error) {
    return NextResponse.redirect(new URL(`/dashboard?zohoError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to start Zoho connection.")}`, process.env.ZOHO_REDIRECT_URI));
  }
}
