import { checkOnboardingSla, syncAllTicketReplies } from "@/lib/tickets";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json({ replies: await syncAllTicketReplies(), sla: await checkOnboardingSla() });
}
