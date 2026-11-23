import { cookies } from "next/headers";

import { readSession } from "@/lib/auth";
import { createHistoricReviewTicket, createManualHistoricReviewRecord, discardHistoricReviewRecord, getHistoricTicketReleaseRun, listHistoricReviewRecords, processHistoricTicketRelease, saveHistoricReviewRecord, stageHistoricWorkbook, startHistoricTicketRelease, updateCreatedHistoricLearner, validateDraftHistoricReviewRecords, type ReviewDraft, type ReviewRecord } from "@/lib/historic-review";
import { archiveApprovedTestTickets } from "@/lib/tickets";
import { rejectUntrustedMutation } from "@/lib/request-security";
import { rejectRateLimitedRequest, routeRateLimits } from "@/lib/request-rate-limit";
import { assertSafeXlsxWorkbook } from "@/lib/workbook-upload-security";

export const runtime = "nodejs";
// A release batch writes the learner ticket and its related operational records.
export const maxDuration = 30;
const permitted = ["admin", "ops_manager"];

async function actor() {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user || !permitted.includes(user.role)) return undefined;
  return user;
}

export async function GET() {
  if (!(await actor())) return Response.json({ error: "Operations Manager access is required." }, { status: 403 });
  return Response.json({ records: await listHistoricReviewRecords(), releaseRun: await getHistoricTicketReleaseRun() });
}

export async function POST(request: Request) {
  const rejected = rejectUntrustedMutation(request); if (rejected) return rejected;
  const user = await actor(); if (!user) return Response.json({ error: "Operations Manager access is required." }, { status: 403 });
  const limited = await rejectRateLimitedRequest(request, "historic-review", routeRateLimits.historicReview); if (limited) return limited;
  if (!request.headers.get("content-type")?.includes("application/json")) {
    const uploadLimited = await rejectRateLimitedRequest(request, "historic-upload", routeRateLimits.historicUpload); if (uploadLimited) return uploadLimited;
  }
  try {
    if (request.headers.get("content-type")?.includes("application/json")) {
      const body = await request.json() as { manual?: boolean };
      if (!body.manual) return Response.json({ error: "Choose a workbook or start a manual learner record." }, { status: 400 });
      const id = await createManualHistoricReviewRecord(user.email);
      return Response.json({ id, records: await listHistoricReviewRecords() });
    }
    const form = await request.formData(); const workbook = form.get("workbook");
    if (!(workbook instanceof File) || !workbook.name.toLowerCase().endsWith(".xlsx") || !workbook.size || workbook.size > 5 * 1024 * 1024) return Response.json({ error: "Choose an approved .xlsx workbook up to 5 MB." }, { status: 400 });
    const bytes = Buffer.from(await workbook.arrayBuffer());
    assertSafeXlsxWorkbook(bytes);
    const count = await stageHistoricWorkbook(bytes, workbook.name, user.email);
    return Response.json({ count, records: await listHistoricReviewRecords() });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Unable to stage historic learners." }, { status: 400 }); }
}

export async function PATCH(request: Request) {
  const rejected = rejectUntrustedMutation(request); if (rejected) return rejected;
  const user = await actor(); if (!user) return Response.json({ error: "Operations Manager access is required." }, { status: 403 });
  const limited = await rejectRateLimitedRequest(request, "historic-review", routeRateLimits.historicReview); if (limited) return limited;
  try {
    const body = await request.json() as { id?: string; draft?: ReviewDraft; state?: ReviewRecord["state"]; create?: boolean; startRelease?: boolean; processRelease?: string; validateDrafts?: boolean; revalidateNeeds?: boolean; validationLimit?: number; updateCreated?: boolean };
    if (body.validateDrafts) {
      const result = await validateDraftHistoricReviewRecords(user.email);
      return Response.json({ ...result, records: await listHistoricReviewRecords() });
    }
    if (body.revalidateNeeds) {
      const result = await validateDraftHistoricReviewRecords(user.email, body.validationLimit ?? 250, "needs_clarification");
      return Response.json({ ...result, records: await listHistoricReviewRecords() });
    }
    if (body.startRelease) return Response.json({ releaseRun: await startHistoricTicketRelease(user.email) });
    if (body.processRelease) return Response.json({ releaseRun: await processHistoricTicketRelease(body.processRelease, user.email) });
    if (body.create && body.id && body.draft) {
      await saveHistoricReviewRecord(body.id, body.draft, "ready", user.email);
      return Response.json({ ticketId: await createHistoricReviewTicket(body.id, user.email), records: await listHistoricReviewRecords() });
    }
    if (body.updateCreated && body.id && body.draft) return Response.json({ ticketId: await updateCreatedHistoricLearner(body.id, body.draft, user.email), records: await listHistoricReviewRecords() });
    if (!body.id || !body.draft || !body.state) return Response.json({ error: "Review record, draft, and state are required." }, { status: 400 });
    const recordState = await saveHistoricReviewRecord(body.id, body.draft, body.state, user.email);
    return Response.json({ recordState, records: await listHistoricReviewRecords() });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Unable to save the review." }, { status: 400 }); }
}

export async function DELETE(request: Request) {
  const rejected = rejectUntrustedMutation(request); if (rejected) return rejected;
  const user = await actor(); if (!user) return Response.json({ error: "Operations Manager access is required." }, { status: 403 });
  const limited = await rejectRateLimitedRequest(request, "historic-review", routeRateLimits.historicReview); if (limited) return limited;
  try {
    const body = await request.json() as { id?: string; archiveApprovedTests?: boolean };
    if (body.archiveApprovedTests) return Response.json({ archivedTicketIds: await archiveApprovedTestTickets(user), records: await listHistoricReviewRecords() });
    if (!body.id) return Response.json({ error: "Choose the staged learner record to delete." }, { status: 400 });
    await discardHistoricReviewRecord(body.id, user.email);
    return Response.json({ records: await listHistoricReviewRecords() });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Unable to delete the staged learner." }, { status: 400 }); }
}
