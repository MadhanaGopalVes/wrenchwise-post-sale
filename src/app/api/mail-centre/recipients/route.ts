import { cookies } from "next/headers";

import { readSession } from "@/lib/auth";
import { rejectRateLimitedRequest, routeRateLimits } from "@/lib/request-rate-limit";
import { canAccessOperations } from "@/lib/roles";
import { searchMailCentreRecipients } from "@/lib/tickets";

export async function GET(request: Request) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user || !canAccessOperations(user.role)) return Response.json({ error: "Operations access is required." }, { status: 403 });
  const limited = await rejectRateLimitedRequest(request, "mail-centre-recipient-search", routeRateLimits.recipientSearch);
  if (limited) return limited;
  const url = new URL(request.url);
  const page = Number(url.searchParams.get("page") ?? "0");
  const pageSize = Number(url.searchParams.get("pageSize") ?? "12");
  try {
    return Response.json(await searchMailCentreRecipients({ query: url.searchParams.get("q") ?? "", batch: url.searchParams.get("batch") ?? "", program: url.searchParams.get("program") ?? "", page: Number.isFinite(page) ? page : 0, pageSize: Number.isFinite(pageSize) ? pageSize : 12 }, user), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Learners could not be loaded. Try again." }, { status: 500 });
  }
}
