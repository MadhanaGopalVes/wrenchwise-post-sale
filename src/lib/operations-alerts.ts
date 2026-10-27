import { isCustomerWaiting, isOnboardingSlaBreached, type Ticket } from "./tickets.ts";
import type { CollectionInstallment } from "./ticket-collections.ts";
import { learningRisk, type AttendanceSummary, type LearningSnapshot } from "./trainercentral-learning.ts";

export type OperationsAlert = { id: string; ticketId: string; reference: string; learnerName: string; severity: "urgent" | "attention" | "info"; title: string; detail: string; action: string };

/** Derives the live alert feed from the permanent learner record; no second notification state can drift. */
export function getOperationsAlerts(ticket: Ticket, installments: CollectionInstallment[], now = Date.now(), learning?: { snapshot?: LearningSnapshot; attendance?: AttendanceSummary }): OperationsAlert[] {
  const alert = (suffix: string, severity: OperationsAlert["severity"], title: string, detail: string, action: string): OperationsAlert => ({ id: `${ticket.id}:${suffix}`, ticketId: ticket.id, reference: ticket.reference, learnerName: ticket.studentName, severity, title, detail, action });
  const alerts: OperationsAlert[] = [];
  if (isCustomerWaiting(ticket)) alerts.push(alert("learner-reply", "urgent", "Learner reply is waiting", "The learner's latest message has no recorded Operations reply.", "Open communication"));
  if (!ticket.opsOwnerEmail) alerts.push(alert("ownership", "urgent", "Ticket needs an Operations owner", "This learner has not yet been assigned to an Operations Associate.", "Assign owner"));
  if (!["onboarded", "future_onboarding", "dropped_off"].includes(ticket.status) && isOnboardingSlaBreached(ticket.createdAt, Boolean(ticket.onboarding.updatedAt), now)) alerts.push(alert("onboarding-sla", "urgent", "Onboarding SLA is at risk", "Onboarding has not been started within the service target.", "Start onboarding"));
  if (ticket.status !== "dropped_off" && ticket.onboarding.batchId && ticket.trainerCentral.status !== "enrolled") {
    alerts.push(alert("lms", "attention", "TrainerCentral access pending", `Batch is assigned; current access status is ${ticket.trainerCentral.status.replaceAll("_", " ")}.`, "Open TrainerCentral"));
  }
  const risk = learningRisk(learning?.snapshot, learning?.attendance);
  if (risk === "critical" || risk === "attention") {
    const attendanceText = learning?.attendance?.attendancePercent === undefined ? "Attendance has not been imported." : `Attendance is ${learning.attendance.attendancePercent}%.`;
    const progressText = learning?.snapshot?.progressPercent === undefined ? "TrainerCentral has not supplied course progress." : `Course progress is ${learning.snapshot.progressPercent}%.`;
    alerts.push(alert(`learning:${risk}`, risk === "critical" ? "urgent" : "attention", risk === "critical" ? "Learner learning risk is critical" : "Learner learning needs attention", `${progressText} ${attendanceText} Review the learner’s Learning Health before intervening.`, "Open TrainerCentral"));
  }
  const due = installments.find((item) => item.key !== "initial" && (item.status === "overdue" || item.status === "pending"));
  if (due) alerts.push(alert(`collection:${due.key}`, due.status === "overdue" ? "urgent" : "attention", due.status === "overdue" ? "EMI payment is overdue" : "EMI payment is due", `${due.label}: ₹${(Math.max(0, due.amountPaise - due.receivedPaise) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })} remains.`, "Open collections"));
  const latestAssignment = ticket.activity.slice().reverse().find((item) => item.type === "assignment");
  if (latestAssignment && now - new Date(latestAssignment.createdAt).getTime() < 86_400_000) alerts.push(alert(`assignment:${latestAssignment.id}`, "info", "Ticket assignment updated", latestAssignment.body, "Review handover"));
  return alerts;
}
