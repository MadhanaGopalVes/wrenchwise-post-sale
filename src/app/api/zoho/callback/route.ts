import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { markZohoConnected } from "@/lib/auth";
import { finishZohoConnection } from "@/lib/zoho";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const savedState = (await cookies()).get("ww_zoho_state")?.value;
  const savedReturn = (await cookies()).get("ww_zoho_return")?.value;
  const returnTo = savedReturn && /^\/(?:admin\/users|dashboard)$/.test(savedReturn) ? savedReturn : "/dashboard";
  const finish = (path: string) => {
    const response = NextResponse.redirect(new URL(path, request.url));
    response.cookies.delete("ww_zoho_state");
    response.cookies.delete("ww_zoho_user");
    response.cookies.delete("ww_zoho_return");
    return response;
  };
  if (!code || !state || !savedState || state !== savedState) return finish("/dashboard?zohoError=verification");
  try {
    const userEmail = (await cookies()).get("ww_zoho_user")?.value;
    const callbackUrl = process.env.ZOHO_REDIRECT_URI ?? new URL("/api/zoho/callback", request.url).toString();
    await finishZohoConnection(code, userEmail, callbackUrl);
    if (userEmail) await markZohoConnected(userEmail);
    return finish(`${returnTo}?zoho=connected`);
  } catch (error) {
    return finish(`${returnTo}?zohoError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to connect Zoho Mail.")}`);
  }
}
