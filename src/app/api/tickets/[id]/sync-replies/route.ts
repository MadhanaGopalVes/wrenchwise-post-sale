import { cookies } from "next/headers";

import { readSession } from "@/lib/auth";
import { syncTicketReplies } from "@/lib/tickets";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
  try {
    const { id } = await context.params;
    return Response.json({ added: await syncTicketReplies(id, user) });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Reply sync failed." }, { status: 400 });
  }
}
