import type { AnalyticsRecord } from "./analytics.ts";

export type AnalyticsCommandFocus = "urgent" | "waiting" | "lms" | "collections" | "handover" | "batch_risk";
export type CommandBriefing = { urgent: number; waiting: number; lmsGaps: number; collectionExposurePaise: number; priority: { title: string; detail: string; focus: AnalyticsCommandFocus }; change: { label: string; detail: string }; outlook: { label: string; detail: string }; friction: Array<{ label: string; count: number; focus: AnalyticsCommandFocus }>; batches: Array<{ name: string; learners: number; readiness: number; gaps: number }> };

export function matchesCommandFocus(record: AnalyticsRecord, focus: AnalyticsCommandFocus) {
  if (focus === "urgent") return record.openTicket && (!record.operationsOwnerEmail || record.learnerWaiting || record.onboardingStatus === "pending_clarity");
  if (focus === "waiting") return record.learnerWaiting;
  if (focus === "lms") return Boolean(record.batchId) && record.trainerCentralStatus !== "enrolled";
  if (focus === "collections") return record.lifecycle !== "dropped_off" && record.pendingPaise > 0;
  if (focus === "handover") return record.onboardingStatus === "pending_clarity" || !record.operationsOwnerEmail;
  return Boolean(record.batchId) && (record.onboardingStatus !== "onboarded" || record.trainerCentralStatus !== "enrolled");
}

function count(records: AnalyticsRecord[], focus: AnalyticsCommandFocus) { return records.filter((record) => matchesCommandFocus(record, focus)).length; }

/** Explainable leadership briefing; it only reports facts already stored in the portal. */
export function getCommandBriefing(records: AnalyticsRecord[], today = new Date()): CommandBriefing {
  const urgent = count(records, "urgent"); const waiting = count(records, "waiting"); const lmsGaps = count(records, "lms"); const handover = count(records, "handover");
  const collectionExposurePaise = records.filter((record) => matchesCommandFocus(record, "collections")).reduce((sum, record) => sum + record.pendingPaise, 0);
  const priority = waiting ? { title: "Reply to learners who are waiting", detail: `${waiting} learner${waiting === 1 ? " is" : "s are"} waiting for an Operations response.`, focus: "waiting" as const } : urgent ? { title: "Restore ownership and clarity", detail: `${urgent} open learner record${urgent === 1 ? " needs" : "s need"} a clear accountable next action.`, focus: "urgent" as const } : lmsGaps ? { title: "Complete batch access", detail: `${lmsGaps} batch-assigned learner${lmsGaps === 1 ? " has" : "s have"} no active TrainerCentral access.`, focus: "lms" as const } : collectionExposurePaise ? { title: "Review active collection commitments", detail: "Pending balances are visible for follow-up; no customer action is sent automatically.", focus: "collections" as const } : { title: "No operational exception in this view", detail: "Keep monitoring the recorded learner journey and incoming work.", focus: "urgent" as const };
  const weekAgo = new Date(today); weekAgo.setDate(today.getDate() - 7); const recent = records.filter((record) => record.saleDate >= weekAgo.toISOString().slice(0, 10)); const recentDropOffs = recent.filter((record) => record.lifecycle === "dropped_off").length;
  const change = { label: `${recent.length} learner${recent.length === 1 ? "" : "s"} added in the last 7 days`, detail: recentDropOffs ? `${recentDropOffs} recorded drop-off${recentDropOffs === 1 ? "" : "s"} in that period.` : "No recorded drop-offs in that period." };
  const outlook = urgent ? { label: `${urgent} learner record${urgent === 1 ? " is" : "s are"} at risk without action`, detail: "Risk means an unassigned, waiting, or clarity-blocked open record—not a prediction about the learner." } : { label: "No immediate open-work risk detected", detail: "This reflects recorded portal activity only." };
  const friction = [{ label: "Ownership or clarification", count: handover, focus: "handover" as const }, { label: "Learner response waiting", count: waiting, focus: "waiting" as const }, { label: "TrainerCentral access", count: lmsGaps, focus: "lms" as const }, { label: "Collections follow-up", count: count(records, "collections"), focus: "collections" as const }].filter((item) => item.count > 0).sort((left, right) => right.count - left.count);
  const batchMap = new Map<string, AnalyticsRecord[]>(); for (const record of records.filter((record) => record.batchId)) batchMap.set(record.batchName, [...(batchMap.get(record.batchName) ?? []), record]);
  const batches = [...batchMap.entries()].map(([name, learners]) => { const ready = learners.filter((record) => record.onboardingStatus === "onboarded" && record.trainerCentralStatus === "enrolled").length; return { name, learners: learners.length, readiness: Math.round(ready / learners.length * 100), gaps: learners.length - ready }; }).sort((left, right) => right.gaps - left.gaps).slice(0, 5);
  return { urgent, waiting, lmsGaps, collectionExposurePaise, priority, change, outlook, friction, batches };
}
