import type { AnalyticsRecord } from "./analytics.ts";

export type AnalyticsInsightId = "unassigned" | "onboarding" | "lms" | "collections" | "dropoffs";

export type AnalyticsInsight = {
  id: AnalyticsInsightId;
  label: string;
  detail: string;
  count: number;
  tone: "urgent" | "attention" | "ready";
};

export function matchesAnalyticsInsight(record: AnalyticsRecord, insight: AnalyticsInsightId) {
  if (insight === "unassigned") return record.openTicket && !record.operationsOwnerEmail;
  if (insight === "onboarding") return record.openTicket && ["not_started", "in_progress", "pending_clarity"].includes(record.onboardingStatus);
  if (insight === "lms") return Boolean(record.batchId) && record.trainerCentralStatus !== "enrolled";
  if (insight === "collections") return record.lifecycle !== "dropped_off" && record.pendingPaise > 0;
  return record.lifecycle === "dropped_off";
}

/** Uses operational records only; no learner content leaves WrenchWise. */
export function getAnalyticsInsights(records: AnalyticsRecord[]): AnalyticsInsight[] {
  const definitions: Omit<AnalyticsInsight, "count">[] = [
    { id: "unassigned", label: "Assign ticket owners", detail: "Open tickets have no Operations owner.", tone: "urgent" },
    { id: "onboarding", label: "Move onboarding forward", detail: "Open learner onboarding needs an Operations action.", tone: "attention" },
    { id: "lms", label: "Complete LMS access", detail: "A batch is assigned but TrainerCentral is not active.", tone: "attention" },
    { id: "collections", label: "Follow up collections", detail: "Active learners still have an amount pending.", tone: "attention" },
    { id: "dropoffs", label: "Review drop-offs", detail: "Use the recorded reasons to improve future sales and onboarding.", tone: "ready" },
  ];
  return definitions.map((insight) => ({ ...insight, count: records.filter((record) => matchesAnalyticsInsight(record, insight.id)).length }));
}
