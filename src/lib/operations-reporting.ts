import { collectionMonthSummary, type CollectionCommandData } from "./collections-command.ts";
import { getExecutiveBriefing } from "./executive-briefing.ts";
import type { AnalyticsRecord } from "./analytics.ts";

export type OperationsReportPoint = { month: string; targetPaise: number; actualPaise: number };

function monthKey(date: Date) { return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`; }

/** The report shows recorded collections beside fixed contractual targets; it never changes either. */
export function getOperationsReport(records: AnalyticsRecord[], collections: CollectionCommandData, month: string) {
  const briefing = getExecutiveBriefing(records, collections, month);
  const selected = new Date(`${month}-01T00:00:00Z`);
  const trend: OperationsReportPoint[] = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const pointDate = new Date(Date.UTC(selected.getUTCFullYear(), selected.getUTCMonth() - offset, 1));
    const pointMonth = monthKey(pointDate);
    const summary = collectionMonthSummary(collections, pointMonth);
    trend.push({ month: pointMonth, targetPaise: summary.emiTargetPaise, actualPaise: summary.emiReceivedPaise });
  }
  return { ...briefing, trend };
}
