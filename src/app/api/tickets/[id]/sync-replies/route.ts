import { cookies } from "next/headers";

import { readSession } from "@/lib/auth";
import { syncTicketReplies } from "@/lib/tickets";
import { rejectUntrustedMutation } from "@/lib/request-security";
import { rejectRateLimitedRequest, routeRateLimits } from "@/lib/request-rate-limit";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const rejected = rejectUntrustedMutation(request); if (rejected) return rejected;
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
  const limited = await rejectRateLimitedRequest(request, "ticket-reply-sync", routeRateLimits.replySync); if (limited) return limited;
  try {
    const { id } = await context.params;
    return Response.json({ added: await syncTicketReplies(id, user) });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Reply sync failed." }, { status: 400 });
  }
}
