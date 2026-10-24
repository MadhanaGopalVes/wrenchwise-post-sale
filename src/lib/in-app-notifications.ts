import type { LocalUser } from "./auth.ts";
import type { Ticket } from "./tickets.ts";
import { listTickets } from "./tickets.ts";

export type InAppNotification = {
  id: string;
  ticketId: string;
  reference: string;
  title: string;
  detail: string;
  href: string;
  createdAt: string;
  severity: "action" | "info";
};

const recent = (value: string, now: number) => now - new Date(value).getTime() < 14 * 24 * 60 * 60 * 1000;

/** Builds a personal, non-persistent alert feed from durable ticket history. */
export function deriveInAppNotifications(tickets: Ticket[], user: Pick<LocalUser, "email" | "role">, now = Date.now()): InAppNotification[] {
  const email = user.email.toLowerCase();
  const notifications: InAppNotification[] = [];

  for (const ticket of tickets) {
    for (const item of ticket.workItems ?? []) {
      if (item.status === "open" && item.ownerEmail.toLowerCase() === email && recent(item.createdAt, now)) {
        notifications.push({ id: `work-${item.id}`, ticketId: ticket.id, reference: ticket.reference, title: "Work item assigned", detail: item.dueAt ? `${item.title} · due ${item.dueAt.replace("T", " at ")}` : item.title, href: `/tickets/${ticket.id}`, createdAt: item.createdAt, severity: "action" });
      }
    }

    if (ticket.opsOwnerEmail?.toLowerCase() === email) {
      const assignment = ticket.activity.findLast((entry) => entry.type === "assignment");
      if (assignment && recent(assignment.createdAt, now)) notifications.push({ id: `assigned-${ticket.id}-${assignment.id}`, ticketId: ticket.id, reference: ticket.reference, title: "Learner record assigned", detail: `${ticket.studentName} is now in your live work.`, href: `/tickets/${ticket.id}`, createdAt: assignment.createdAt, severity: "action" });
    }

    if (ticket.salesOwnerEmail.toLowerCase() === email) {
      for (const entry of ticket.activity) {
        if (entry.type === "work_item" && entry.body.startsWith("Sales action requested") && recent(entry.createdAt, now)) {
          notifications.push({ id: `sales-${entry.id}`, ticketId: ticket.id, reference: ticket.reference, title: "Sales action requested", detail: `${ticket.studentName}: ${entry.body.replace(/^Sales action requested from [^:]+:\s*/, "")}`, href: `/tickets/${ticket.id}`, createdAt: entry.createdAt, severity: "action" });
        }
      }
    }
  }

  return notifications.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 12);
}

export async function getInAppNotifications(user: Pick<LocalUser, "email" | "role">) {
  return deriveInAppNotifications(await listTickets(), user);
}
