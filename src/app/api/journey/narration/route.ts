import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { readSession } from "@/lib/auth";
import { canAccessOperations } from "@/lib/roles";
import { rejectRateLimitedRequest, routeRateLimits } from "@/lib/request-rate-limit";

/**
 * Backend-only seam for a future approved cloud TTS adapter. No provider, key,
 * or generated audio is exposed until that adapter is explicitly configured.
 */
export async function POST(request: Request) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user || !canAccessOperations(user.role)) return NextResponse.json({ mode: "browser", reason: "Sign in to use narration." }, { status: 401 });
  const limited = await rejectRateLimitedRequest(request, "journey-narration", routeRateLimits.narration); if (limited) return limited;

  const body = await request.json().catch(() => null) as { text?: unknown; language?: unknown; speed?: unknown } | null;
  if (!body || typeof body.text !== "string" || body.text.length < 1 || body.text.length > 2000 || typeof body.language !== "string" || typeof body.speed !== "number") {
    return NextResponse.json({ mode: "browser", reason: "Narration request was invalid." }, { status: 400 });
  }

  // Deliberately no generic remote endpoint: a provider adapter must be approved,
  // server-side, and use environment-only credentials before cloud audio is enabled.
  return NextResponse.json({ mode: "browser", reason: "Cloud narration is not configured; using this device voice instead." });
}
