export type CollectionCommandInstallment = {
  ticketId: string;
  reference: string;
  studentId: string;
  learnerName: string;
  programme: string;
  batchName: string;
  ownerEmail: string;
  ownerName: string;
  installmentKey: string;
  dueOn: string;
  agreedPaise: number;
  receivedPaise: number;
};

export type CollectionCommandReceipt = {
  ticketId: string;
  installmentKey: string;
  paidOn: string;
  amountPaise: number;
};

export type CollectionCommandException = {
  ticketId: string;
  learnerName: string;
  reason: string;
};

export type CollectionCommandData = {
  installments: CollectionCommandInstallment[];
  receipts: CollectionCommandReceipt[];
  exceptions: CollectionCommandException[];
};

export type CollectionRecoveryRow = CollectionCommandInstallment & {
  outstandingPaise: number;
  ageingDays: number;
  state: "due_this_month" | "overdue";
};

export type CollectionMonthSummary = {
  month: string;
  targetLearners: number;
  emiTargetPaise: number;
  emiReceivedPaise: number;
  currentMonthMatchedPaise: number;
  currentMonthPendingPaise: number;
  earlierOverduePaise: number;
  lateRecoveryPaise: number;
  earlyEmiPaise: number;
  initialPaymentsReceivedPaise: number;
  recoveryRows: CollectionRecoveryRow[];
  exceptions: CollectionCommandException[];
};

function dateOnly(value: string) { return value.slice(0, 10); }

function assertMonth(month: string) {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error("Choose a valid reporting month.");
  return month;
}

function startOfMonth(month: string) { return `${assertMonth(month)}-01`; }

function nextMonth(month: string) {
  const [year, monthNumber] = assertMonth(month).split("-").map(Number);
  return `${year + Math.floor(monthNumber / 12)}-${String(monthNumber % 12 + 1).padStart(2, "0")}-01`;
}

function daysBetween(earlier: string, later: string) {
  return Math.max(0, Math.floor((Date.parse(`${dateOnly(later)}T00:00:00Z`) - Date.parse(`${dateOnly(earlier)}T00:00:00Z`)) / 86_400_000));
}

/**
 * Projects the contractual EMI schedule and append-only ledger into one month.
 * Receipts never carry forward: they count only against their explicitly linked
 * installment. Initial payments remain admission cash, never an EMI target.
 */
export function collectionMonthSummary(data: CollectionCommandData, month: string): CollectionMonthSummary {
  const startsOn = startOfMonth(month);
  const endsBefore = nextMonth(month);
  const schedule = data.installments.filter((item) => item.agreedPaise > 0 && /^\d{4}-\d{2}-\d{2}$/.test(item.dueOn));
  const byInstallment = new Map(schedule.map((item) => [`${item.ticketId}:${item.installmentKey}`, item]));
  const currentMonthItems = schedule.filter((item) => item.dueOn >= startsOn && item.dueOn < endsBefore);
  const earlierItems = schedule.filter((item) => item.dueOn < startsOn);
  const receivedThisMonth = data.receipts.filter((receipt) => receipt.paidOn >= startsOn && receipt.paidOn < endsBefore);
  const emiReceipts = receivedThisMonth.filter((receipt) => receipt.installmentKey.startsWith("emi-") && byInstallment.has(`${receipt.ticketId}:${receipt.installmentKey}`));
  const initialPaymentsReceivedPaise = receivedThisMonth.filter((receipt) => receipt.installmentKey === "initial").reduce((sum, receipt) => sum + receipt.amountPaise, 0);
  const remaining = (item: CollectionCommandInstallment) => Math.max(0, item.agreedPaise - item.receivedPaise);
  const currentMonthPendingPaise = currentMonthItems.reduce((sum, item) => sum + remaining(item), 0);
  const earlierOverduePaise = earlierItems.reduce((sum, item) => sum + remaining(item), 0);
  const currentMonthMatchedPaise = currentMonthItems.reduce((sum, item) => sum + Math.min(item.agreedPaise, Math.max(0, item.receivedPaise)), 0);
  const lateRecoveryPaise = emiReceipts.filter((receipt) => (byInstallment.get(`${receipt.ticketId}:${receipt.installmentKey}`)?.dueOn ?? endsBefore) < startsOn).reduce((sum, receipt) => sum + receipt.amountPaise, 0);
  const earlyEmiPaise = emiReceipts.filter((receipt) => (byInstallment.get(`${receipt.ticketId}:${receipt.installmentKey}`)?.dueOn ?? startsOn) >= endsBefore).reduce((sum, receipt) => sum + receipt.amountPaise, 0);
  const recoveryRows = [...earlierItems, ...currentMonthItems]
    .filter((item) => remaining(item) > 0)
    .map((item) => ({ ...item, outstandingPaise: remaining(item), ageingDays: daysBetween(item.dueOn, startsOn), state: item.dueOn < startsOn ? "overdue" as const : "due_this_month" as const }))
    .sort((left, right) => right.ageingDays - left.ageingDays || right.outstandingPaise - left.outstandingPaise || left.dueOn.localeCompare(right.dueOn));

  return {
    month,
    targetLearners: new Set(currentMonthItems.map((item) => item.ticketId)).size,
    emiTargetPaise: currentMonthItems.reduce((sum, item) => sum + item.agreedPaise, 0),
    emiReceivedPaise: emiReceipts.reduce((sum, receipt) => sum + receipt.amountPaise, 0),
    currentMonthMatchedPaise,
    currentMonthPendingPaise,
    earlierOverduePaise,
    lateRecoveryPaise,
    earlyEmiPaise,
    initialPaymentsReceivedPaise,
    recoveryRows,
    exceptions: data.exceptions,
  };
}
