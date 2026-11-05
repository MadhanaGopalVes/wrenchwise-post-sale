import { collectionMonthSummary, type CollectionCommandData } from "./collections-command.ts";
import type { AnalyticsRecord } from "./analytics.ts";

export type ExecutiveBriefingException = {
  id: "overdue" | "owner" | "onboarding" | "lms";
  label: string;
  detail: string;
  learners: number;
  amountPaise?: number;
  action: string;
};

export type ExecutiveBriefingRow = {
  ticketId: string;
  learnerName: string;
  programme: string;
  owner: string;
  status: string;
  nextAction: string;
};

export type ExecutiveBriefing = {
  targetPaise: number;
  actualPaise: number;
  shortfallPaise: number;
  overdueLearners: number;
  exceptions: ExecutiveBriefingException[];
  onboardingRate: number;
  onboardingCount: number;
  activeLearners: number;
  ownerGaps: number;
  learningAccessRate: number;
  learningAccessCount: number;
  mappedLearners: number;
  rows: ExecutiveBriefingRow[];
};

function percentage(numerator: number, denominator: number) {
  return denominator ? Math.round(numerator / denominator * 100) : 0;
}

/**
 * A read-only, explainable leadership view. It deliberately reports the
 * contractual schedule and recorded cash separately; it does not predict cash
 * or infer a learner's likelihood to pay.
 */
export function getExecutiveBriefing(records: AnalyticsRecord[], collections: CollectionCommandData, month: string): ExecutiveBriefing {
  const summary = collectionMonthSummary(collections, month);
  const active = records.filter((record) => record.lifecycle !== "dropped_off");
  const overdueTickets = new Set(summary.recoveryRows.filter((row) => row.state === "overdue").map((row) => row.ticketId));
  const ownerGapRecords = active.filter((record) => record.openTicket && !record.operationsOwnerEmail);
  const onboardingGapRecords = active.filter((record) => record.openTicket && record.onboardingStatus !== "onboarded" && record.onboardingStatus !== "future_onboarding");
  const mapped = active.filter((record) => Boolean(record.batchId));
  const learningAccess = mapped.filter((record) => record.trainerCentralStatus === "enrolled");
  const onboardingComplete = active.filter((record) => record.onboardingStatus === "onboarded");
  const shortfallPaise = Math.max(0, summary.emiTargetPaise - summary.emiReceivedPaise);
  const exceptionCandidates: ExecutiveBriefingException[] = [
    { id: "overdue", label: "Earlier EMI overdue", detail: "Contractual EMI commitments due before this reporting month.", learners: overdueTickets.size, amountPaise: summary.earlierOverduePaise, action: "Open collections work" },
    { id: "owner", label: "Owner not assigned", detail: "Open learner records with no accountable Operations owner.", learners: ownerGapRecords.length, action: "Assign an Operations owner" },
    { id: "onboarding", label: "Onboarding needs action", detail: "Open active learner records not yet onboarded or intentionally held for a future batch.", learners: onboardingGapRecords.length, action: "Review onboarding work" },
    { id: "lms", label: "Learning access pending", detail: "Batch-mapped learners without confirmed TrainerCentral access.", learners: mapped.length - learningAccess.length, action: "Review learning access" },
  ];
  const exceptions = exceptionCandidates.filter((item) => item.learners > 0 || item.amountPaise);

  const rowByTicket = new Map<string, ExecutiveBriefingRow>();
  for (const row of summary.recoveryRows) {
    const record = records.find((item) => item.ticketId === row.ticketId);
    if (!record) continue;
    if (row.state === "overdue" || !rowByTicket.has(record.ticketId)) rowByTicket.set(record.ticketId, { ticketId: record.ticketId, learnerName: record.learnerName, programme: record.programme, owner: record.operationsOwnerName, status: row.state === "overdue" ? "EMI overdue" : "EMI due", nextAction: "Open collections" });
  }
  for (const record of ownerGapRecords) rowByTicket.set(record.ticketId, { ticketId: record.ticketId, learnerName: record.learnerName, programme: record.programme, owner: "Unassigned", status: "Owner gap", nextAction: "Assign Operations owner" });
  for (const record of onboardingGapRecords) if (!rowByTicket.has(record.ticketId)) rowByTicket.set(record.ticketId, { ticketId: record.ticketId, learnerName: record.learnerName, programme: record.programme, owner: record.operationsOwnerName, status: "Onboarding pending", nextAction: "Review onboarding" });

  return {
    targetPaise: summary.emiTargetPaise,
    actualPaise: summary.emiReceivedPaise,
    shortfallPaise,
    overdueLearners: overdueTickets.size,
    exceptions,
    onboardingRate: percentage(onboardingComplete.length, active.length),
    onboardingCount: onboardingComplete.length,
    activeLearners: active.length,
    ownerGaps: ownerGapRecords.length,
    learningAccessRate: percentage(learningAccess.length, mapped.length),
    learningAccessCount: learningAccess.length,
    mappedLearners: mapped.length,
    rows: [...rowByTicket.values()].slice(0, 12),
  };
}
