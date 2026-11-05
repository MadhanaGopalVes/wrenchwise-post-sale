import { recordRazorpayWebhook, verifyRazorpayWebhookSignature } from "@/lib/razorpay";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET; const body = Buffer.from(await request.arrayBuffer());
  if (!secret || !verifyRazorpayWebhookSignature(secret, body, request.headers.get("x-razorpay-signature"))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try { return Response.json(await recordRazorpayWebhook(body)); }
  catch (error) { console.error("Razorpay webhook processing failed", error instanceof Error ? error.message : error); return Response.json({ error: "Unable to process Razorpay webhook." }, { status: 500 }); }
}
