import type { AnalyticsRecord } from "./analytics.ts";

export type CollectionGroupBy = "programme" | "salesAgent" | "batch" | "month";

export function collectionAttention(records: AnalyticsRecord[], groupBy: CollectionGroupBy) {
  const groups = new Map<string, { label: string; learners: number; pendingPaise: number; overdue: number }>();
  for (const record of records.filter((item) => item.paymentPlan === "EMI" && item.pendingPaise > 0 && item.lifecycle !== "dropped_off")) {
    const label = groupBy === "programme" ? record.programme : groupBy === "salesAgent" ? record.salesAgentName : groupBy === "batch" ? record.batchName : record.saleDate.slice(0, 7) || "No sale date";
    const current = groups.get(label) ?? { label, learners: 0, pendingPaise: 0, overdue: 0 };
    current.learners += 1; current.pendingPaise += record.pendingPaise; current.overdue += record.collectionStatus === "not_received" ? 1 : 0;
    groups.set(label, current);
  }
  return [...groups.values()].sort((left, right) => right.pendingPaise - left.pendingPaise);
}

export function dropOffInsights(records: AnalyticsRecord[]) {
  const groups = new Map<string, { reason: string; learners: number; programmes: Set<string>; agents: Set<string>; batches: Set<string> }>();
  for (const record of records.filter((item) => item.lifecycle === "dropped_off")) {
    const reason = record.dropOffReason || "Reason not recorded";
    const current = groups.get(reason) ?? { reason, learners: 0, programmes: new Set<string>(), agents: new Set<string>(), batches: new Set<string>() };
    current.learners += 1; current.programmes.add(record.programme); current.agents.add(record.salesAgentName); current.batches.add(record.batchName); groups.set(reason, current);
  }
  return [...groups.values()].sort((left, right) => right.learners - left.learners).map((item) => ({ ...item, programmes: [...item.programmes], agents: [...item.agents], batches: [...item.batches] }));
}

export function operationsQuality(records: AnalyticsRecord[]) {
  const people = new Map<string, AnalyticsRecord[]>();
  for (const record of records) { const key = record.operationsOwnerName || "Unassigned"; people.set(key, [...(people.get(key) ?? []), record]); }
  return [...people.entries()].map(([name, owned]) => {
    const firstResponses = owned.map((record) => record.firstResponseMinutes).filter((value): value is number => value !== undefined);
    return { name, learners: owned.length, onboarded: owned.filter((record) => record.onboardingStatus === "onboarded").length, lmsActive: owned.filter((record) => record.trainerCentralStatus === "enrolled").length, waiting: owned.filter((record) => record.learnerWaiting).length, reopened: owned.filter((record) => record.reopened).length, firstResponseMinutes: firstResponses.length ? Math.round(firstResponses.reduce((sum, value) => sum + value, 0) / firstResponses.length) : undefined };
  }).sort((left, right) => right.learners - left.learners);
}
