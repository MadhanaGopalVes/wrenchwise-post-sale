import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { JourneyPlayground } from "./JourneyPlayground";
import { readSession } from "@/lib/auth";
import { canAccessOperations, canEditOperationsTicket } from "@/lib/roles";
import { canViewTicket, listTickets } from "@/lib/tickets";
import { getTicketCollections } from "@/lib/ticket-collections";
import { journeyForTicket } from "@/lib/journey-playground";

export default async function JourneyPage() {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (!canAccessOperations(user.role)) redirect("/dashboard");
  const visible = (await listTickets()).filter((ticket) => canViewTicket(ticket, user));
  const scoped = user.role === "ops_associate" ? visible.filter((ticket) => canEditOperationsTicket(user.role, user.email, ticket.opsOwnerEmail)) : visible;
  const learners = await Promise.all(scoped.slice(0, 200).map(async (ticket) => {
    const collections = await getTicketCollections(ticket);
    return journeyForTicket(ticket, collections.installments.some((item) => item.status === "overdue" || item.status === "pending"));
  }));
  const roleLabel = user.role === "ops_associate" ? "Assigned learners only" : "Operations learner view";
  return <JourneyPlayground learners={learners} roleLabel={roleLabel} />;
}
