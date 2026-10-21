import { checkOnboardingSla, syncAllTicketReplies } from "@/lib/tickets";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const replies = await syncAllTicketReplies().catch((error) => ({ added: 0, failures: 1, error: error instanceof Error ? error.message : "Reply reconciliation failed." }));
  // A temporary mailbox issue must never prevent the independent onboarding SLA check.
  const sla = await checkOnboardingSla();
  return Response.json({ replies, sla });
}
