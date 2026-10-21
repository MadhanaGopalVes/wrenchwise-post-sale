import { checkOnboardingSla, syncAllTicketReplies, syncSharedOperationsInbox } from "@/lib/tickets";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const [replies, sharedInbox] = await Promise.all([
    syncAllTicketReplies().catch((error) => ({ added: 0, failures: 1, error: error instanceof Error ? error.message : "Reply reconciliation failed." })),
    syncSharedOperationsInbox().catch((error) => ({ added: 0, matched: 0, needsMatching: 0, skipped: 0, error: error instanceof Error ? error.message : "Shared inbox reconciliation failed." })),
  ]);
  // A temporary mailbox issue must never prevent the independent onboarding SLA check.
  const sla = await checkOnboardingSla();
  return Response.json({ replies, sharedInbox, sla });
}
