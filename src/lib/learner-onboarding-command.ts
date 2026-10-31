import type { AnalyticsRecord } from "./analytics.ts";

export type LearnerCommandFocus = "all" | "onboarding" | "access" | "waiting" | "learning" | "ownership";

export type LearnerActionRow = {
  ticketId: string;
  reference: string;
  learnerName: string;
  studentId: string;
  ownerName: string;
  focus: Exclude<LearnerCommandFocus, "all">;
  reason: string;
  priority: number;
};

export type LearnerOnboardingSummary = {
  activeLearners: number;
  onboardedLearners: number;
  onboardingNeedsAction: number;
  accessGaps: number;
  learnersWaiting: number;
  learningSynced: number;
  learningNeedsAttention: number;
  unassignedLearners: number;
  actions: LearnerActionRow[];
  batches: Array<{ name: string; learners: number; onboarded: number; accessGaps: number; learningNeedsAttention: number }>;
  owners: Array<{ name: string; learners: number; onboardingNeedsAction: number; waiting: number; unassigned: boolean }>;
};

function isActive(record: AnalyticsRecord) {
  return record.lifecycle !== "dropped_off";
}

function needsOnboarding(record: AnalyticsRecord) {
  return isActive(record) && !["onboarded", "future_onboarding"].includes(record.onboardingStatus);
}

function hasAccessGap(record: AnalyticsRecord) {
  return isActive(record) && Boolean(record.batchId) && record.trainerCentralStatus !== "enrolled";
}

function needsLearningAttention(record: AnalyticsRecord) {
  return isActive(record) && (record.learningRisk === "attention" || record.learningRisk === "critical");
}

export function matchesLearnerCommandFocus(record: AnalyticsRecord, focus: LearnerCommandFocus) {
  if (focus === "all") return isActive(record);
  if (focus === "onboarding") return needsOnboarding(record);
  if (focus === "access") return hasAccessGap(record);
  if (focus === "waiting") return isActive(record) && record.learnerWaiting;
  if (focus === "learning") return needsLearningAttention(record);
  return isActive(record) && !record.operationsOwnerEmail;
}

/** Read-only learner journey projection. It never estimates learning or changes ticket state. */
export function getLearnerOnboardingSummary(records: AnalyticsRecord[]): LearnerOnboardingSummary {
  const active = records.filter(isActive);
  const actionByTicket = new Map<string, LearnerActionRow>();
  const addAction = (record: AnalyticsRecord, focus: LearnerActionRow["focus"], reason: string, priority: number) => {
    const current = actionByTicket.get(record.ticketId);
    if (!current || priority > current.priority) actionByTicket.set(record.ticketId, {
      ticketId: record.ticketId, reference: record.reference, learnerName: record.learnerName, studentId: record.studentId,
      ownerName: record.operationsOwnerName, focus, reason, priority,
    });
  };

  for (const record of active) {
    if (record.learnerWaiting) addAction(record, "waiting", "Learner is waiting for an Operations response", 100);
    if (!record.operationsOwnerEmail) addAction(record, "ownership", "An Operations owner still needs to be assigned", 90);
    if (record.onboardingStatus === "pending_clarity") addAction(record, "onboarding", "Onboarding is blocked pending clarification", 85);
    else if (needsOnboarding(record)) addAction(record, "onboarding", "Onboarding has not been completed", 70);
    if (hasAccessGap(record)) addAction(record, "access", "Batch is assigned but TrainerCentral access is not active", 60);
    if (record.learningRisk === "critical") addAction(record, "learning", "Documented learning data needs immediate attention", 50);
    else if (record.learningRisk === "attention") addAction(record, "learning", "Documented learning data needs follow-up", 40);
  }

  const batchMap = new Map<string, AnalyticsRecord[]>();
  for (const record of active.filter((item) => item.batchId)) batchMap.set(record.batchName, [...(batchMap.get(record.batchName) ?? []), record]);
  const batches = [...batchMap.entries()].map(([name, learners]) => ({
    name,
    learners: learners.length,
    onboarded: learners.filter((record) => record.onboardingStatus === "onboarded").length,
    accessGaps: learners.filter(hasAccessGap).length,
    learningNeedsAttention: learners.filter(needsLearningAttention).length,
  })).sort((left, right) => right.accessGaps - left.accessGaps || right.learners - left.learners);

  const ownerMap = new Map<string, AnalyticsRecord[]>();
  for (const record of active) {
    const key = record.operationsOwnerEmail || "__unassigned__";
    ownerMap.set(key, [...(ownerMap.get(key) ?? []), record]);
  }
  const owners = [...ownerMap.entries()].map(([key, learners]) => ({
    name: key === "__unassigned__" ? "Unassigned" : learners[0]?.operationsOwnerName || "Unassigned",
    learners: learners.length,
    onboardingNeedsAction: learners.filter(needsOnboarding).length,
    waiting: learners.filter((record) => record.learnerWaiting).length,
    unassigned: key === "__unassigned__",
  })).sort((left, right) => Number(right.unassigned) - Number(left.unassigned) || right.onboardingNeedsAction - left.onboardingNeedsAction || right.learners - left.learners);

  return {
    activeLearners: active.length,
    onboardedLearners: active.filter((record) => record.onboardingStatus === "onboarded").length,
    onboardingNeedsAction: active.filter(needsOnboarding).length,
    accessGaps: active.filter(hasAccessGap).length,
    learnersWaiting: active.filter((record) => record.learnerWaiting).length,
    learningSynced: active.filter((record) => record.learningRisk && record.learningRisk !== "unavailable").length,
    learningNeedsAttention: active.filter(needsLearningAttention).length,
    unassignedLearners: active.filter((record) => !record.operationsOwnerEmail).length,
    actions: [...actionByTicket.values()].sort((left, right) => right.priority - left.priority || left.learnerName.localeCompare(right.learnerName)),
    batches,
    owners,
  };
}
