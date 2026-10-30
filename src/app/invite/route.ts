import { NextRequest, NextResponse } from "next/server";

import { createPasswordSetupSession } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const email = request.nextUrl.searchParams.get("email") ?? "";
  const token = request.nextUrl.searchParams.get("token") ?? "";
  try {
    const session = await createPasswordSetupSession(email, token);
    const response = NextResponse.redirect(new URL("/set-password", request.url));
    response.cookies.set("ww_password_setup", session, { httpOnly: true, sameSite: "strict", secure: request.nextUrl.protocol === "https:", maxAge: 600, path: "/" });
    return response;
  } catch {
    return NextResponse.redirect(new URL("/set-password?error=This%20invitation%20is%20invalid%20or%20expired.%20Ask%20an%20administrator%20for%20a%20new%20link.", request.url));
  }
}
