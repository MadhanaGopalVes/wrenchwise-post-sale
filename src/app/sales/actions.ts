"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { createTicket } from "@/lib/tickets";

export async function submitSale(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user || !["admin", "operations", "sales", "sales_manager", "sales_associate"].includes(user.role)) redirect("/login?error=unauthorized");
  let ticket;
  try {
    ticket = await createTicket(Object.fromEntries(formData.entries()), user.email);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to create ticket.";
    redirect(`/sales?error=${encodeURIComponent(message)}`);
  }
  redirect(`/tickets/${ticket.id}?created=1`);
}
