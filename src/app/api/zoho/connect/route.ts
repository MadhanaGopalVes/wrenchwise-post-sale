import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { readSession } from "@/lib/auth";
import { createZohoState, zohoStartUrl } from "@/lib/zoho";

export async function GET(request: Request) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  try {
    const state = createZohoState();
    const returnTo = new URL(request.url).searchParams.get("returnTo");
    const safeReturnTo = returnTo && /^\/(?:admin\/users|dashboard)$/.test(returnTo) ? returnTo : "/dashboard";
    const callbackUrl = process.env.ZOHO_REDIRECT_URI ?? new URL("/api/zoho/callback", request.url).toString();
    const response = NextResponse.redirect(zohoStartUrl(state, callbackUrl));
    const cookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: request.url.startsWith("https:"), maxAge: 600, path: "/" };
    response.cookies.set("ww_zoho_state", state, cookieOptions);
    response.cookies.set("ww_zoho_user", user.email, cookieOptions);
    response.cookies.set("ww_zoho_return", safeReturnTo, cookieOptions);
    return response;
  } catch (error) {
    return NextResponse.redirect(new URL(`/dashboard?zohoError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to start Zoho connection.")}`, request.url));
  }
}
