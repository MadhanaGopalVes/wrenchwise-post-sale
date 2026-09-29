import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { finishZohoConnection } from "@/lib/zoho";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const savedState = (await cookies()).get("ww_zoho_state")?.value;
  const finish = (path: string) => {
    const response = NextResponse.redirect(new URL(path, request.url));
    response.cookies.delete("ww_zoho_state");
    return response;
  };
  if (!code || !state || !savedState || state !== savedState) return finish("/dashboard?zohoError=verification");
  try {
    await finishZohoConnection(code);
    return finish("/dashboard?zoho=connected");
  } catch (error) {
    return finish(`/dashboard?zohoError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to connect Zoho Mail.")}`);
  }
}
