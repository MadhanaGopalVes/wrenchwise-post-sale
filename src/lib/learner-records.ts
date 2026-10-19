export const dropOffReasons = [
  "payment_issue",
  "no_response",
  "schedule_or_batch_mismatch",
  "sales_expectation_mismatch",
  "personal_reason",
  "program_change",
  "other",
] as const;

export type DropOffReason = (typeof dropOffReasons)[number];
export type LearnerOutcomeStatus = "not_started" | "active" | "future_onboarding" | "dropped_off";
export type PaymentPlanSource = "sales_initial" | "operations_revision" | "historic_import";
export type PaymentEntryType = "payment" | "adjustment" | "refund" | "historic_import";

export type LearnerOutcome = {
  status: LearnerOutcomeStatus;
  dropOffReason?: DropOffReason;
  dropOffDate?: string;
  notes?: string;
};

export type PaymentPlanInput = {
  agreedTotalPaise: number;
  monthlyInstallmentPaise: number;
  tenureMonths: number;
  startsOn?: string;
  source: PaymentPlanSource;
  note?: string;
};

export type PaymentLedgerInput = {
  amountPaise: number;
  paidOn: string;
  paymentReference?: string;
  paymentMethod?: string;
  entryType: PaymentEntryType;
  note?: string;
};

function validDate(value: string | undefined) {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime()));
}

function integerMoney(value: number, label: string, allowNegative = false) {
  if (!Number.isSafeInteger(value) || (!allowNegative && value < 0)) throw new Error(`${label} must be recorded as a whole number of paise.`);
}

/** Validates the immutable plan payload before a new version is recorded. */
export function validatePaymentPlan(input: PaymentPlanInput) {
  integerMoney(input.agreedTotalPaise, "Agreed total");
  integerMoney(input.monthlyInstallmentPaise, "Monthly EMI");
  if (!Number.isInteger(input.tenureMonths) || input.tenureMonths < 1 || input.tenureMonths > 120) throw new Error("EMI tenure must be between 1 and 120 months.");
  if (!input.monthlyInstallmentPaise) throw new Error("Monthly EMI must be greater than zero.");
  if (input.startsOn && !validDate(input.startsOn)) throw new Error("EMI start date must be a valid date.");
  if (input.note && input.note.length > 1_000) throw new Error("EMI plan note is too long.");
  return input;
}

/** Payment entries are append-only; corrections are explicit adjustments or refunds. */
export function validatePaymentLedgerEntry(input: PaymentLedgerInput) {
  integerMoney(input.amountPaise, "Payment amount", input.entryType === "adjustment" || input.entryType === "refund");
  if (!input.amountPaise) throw new Error("Payment amount cannot be zero.");
  if (!validDate(input.paidOn)) throw new Error("Payment date must be valid.");
  if (input.paymentReference && input.paymentReference.length > 200) throw new Error("Payment reference is too long.");
  if (input.paymentMethod && input.paymentMethod.length > 100) throw new Error("Payment method is too long.");
  if (input.note && input.note.length > 1_000) throw new Error("Payment note is too long.");
  return input;
}

export function validateLearnerOutcome(input: LearnerOutcome) {
  if (input.status === "dropped_off") {
    if (!input.dropOffReason || !dropOffReasons.includes(input.dropOffReason)) throw new Error("Select an approved drop-off reason.");
    if (!validDate(input.dropOffDate)) throw new Error("Drop-off date must be valid.");
  } else if (input.dropOffReason || input.dropOffDate) {
    throw new Error("Drop-off details are allowed only when the learner outcome is Dropped Off.");
  }
  if (input.notes && input.notes.length > 5_000) throw new Error("Learner outcome notes are too long.");
  return input;
}

export function collectionSummary(agreedTotalPaise: number, payments: Array<Pick<PaymentLedgerInput, "amountPaise">>) {
  integerMoney(agreedTotalPaise, "Agreed total");
  const collectedPaise = payments.reduce((total, payment) => total + payment.amountPaise, 0);
  return { collectedPaise, pendingPaise: Math.max(0, agreedTotalPaise - collectedPaise) };
}
