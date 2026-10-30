"use client";

import { useState } from "react";

import { submitSale } from "@/app/sales/actions";
import { programs } from "@/lib/programs";

const money = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;

export function SaleForm() {
  const [programKey, setProgramKey] = useState<string>(programs[0].key);
  const [agreedFee, setAgreedFee] = useState("");
  const [initialPayment, setInitialPayment] = useState("");
  const [paymentPlan, setPaymentPlan] = useState<"full_payment" | "emi">("full_payment");
  const program = programs.find((item) => item.key === programKey) ?? programs[0];
  const agreedPaise = Math.round(Number(agreedFee || 0) * 100);
  const initialPaymentPaise = Math.round(Number(initialPayment || 0) * 100);
  const balancePaise = Math.max(0, agreedPaise - initialPaymentPaise);
  const discountPaise = program.feePaise - agreedPaise;
  const discountLabel = !agreedFee ? "Enter agreed fee" : discountPaise >= 0 ? money(discountPaise) : "Agreed fee exceeds program fee";
  return (
    <form action={submitSale} className="saleIntakeForm">
      <div className="saleIntakeLayout"><div className="saleIntakeSections">
        <section className="saleFormSection" aria-labelledby="learner-details"><header><span>1</span><div><h2 id="learner-details">Learner details</h2><p>Capture the information Operations needs to begin the handover.</p></div></header><div className="saleFormGrid"><label>Student name<input name="studentName" required /></label><label>Email ID<input name="email" type="email" required /></label><label>Phone number<input name="phone" required /></label></div></section>
        <section className="saleFormSection" aria-labelledby="course-agreement"><header><span>2</span><div><h2 id="course-agreement">Course agreement</h2><p>Select the sold programme or bundle, then confirm the agreed price.</p></div></header><div className="saleFormGrid"><label>Programme or bundle<select name="programKey" value={programKey} onChange={(event) => setProgramKey(event.target.value)} required>{programs.map((item) => <option value={item.key} key={item.key}>{item.name}</option>)}</select></label><label>Catalog fee<input value={money(program.feePaise)} readOnly /></label><label>Agreed fee (₹)<input name="agreedPrice" type="number" min="0.01" step="0.01" value={agreedFee} onChange={(event) => setAgreedFee(event.target.value)} required /></label><label>Discount from catalog<input value={discountLabel} readOnly /></label></div></section>
        <section className="saleFormSection" aria-labelledby="collection-commitment"><header><span>3</span><div><h2 id="collection-commitment">Collection commitment</h2><p>Separate the sales-time payment from any remaining EMI commitment.</p></div></header><div className="saleFormGrid"><label>Initial payment received (₹)<input name="initialPayment" type="number" min="0" step="0.01" value={initialPayment} onChange={(event) => setInitialPayment(event.target.value)} /><small>Recorded as the initial sales collection.</small></label><label>Payment ID / receipt reference<input name="paymentId" /><small>Optional, but useful for reconciliation.</small></label><label>Payment plan<select name="paymentPlanType" value={paymentPlan} onChange={(event) => setPaymentPlan(event.target.value as "full_payment" | "emi")}><option value="full_payment">Full payment</option><option value="emi">Monthly EMI</option></select></label>{paymentPlan === "emi" && <><label>Regular monthly EMI (₹)<input name="monthlyEmi" type="number" min="0.01" step="0.01" required /><small>The final EMI amount is set from the agreement.</small></label><label>EMI tenure (months)<input name="emiTenure" type="number" min="1" max="120" required /><small>Any agreed tenure from 1 to 120 months.</small></label><label>First EMI month<input name="emiStartsOn" type="date" required /></label></>}</div></section>
        <section className="saleFormSection" aria-labelledby="delivery-handover"><header><span>4</span><div><h2 id="delivery-handover">Delivery handover</h2><p>Give Operations the timing, learner context, and faculty expectations they need.</p></div></header><div className="saleFormGrid"><label>Batch / timing expectations<input name="batchTiming" required /></label><label>Prerequisite confirmation<input name="prerequisiteConfirmation" required /></label><label className="saleFormWide">Special case / instructions<textarea name="specialInstructions" rows={3} /></label><label className="saleFormWide">Trainer / faculty expectations<textarea name="trainerExpectations" rows={3} /></label></div></section>
      </div><aside className="saleHandoverSummary" aria-label="Handover summary"><div><span>Operations handover</span><h2>Ready to create</h2><p>This review uses only the values entered in the form.</p></div><dl><div><dt>Programme</dt><dd>{program.name}</dd></div><div><dt>Catalog fee</dt><dd>{money(program.feePaise)}</dd></div><div><dt>Agreed fee</dt><dd>{agreedFee ? money(agreedPaise) : "Not entered"}</dd></div><div><dt>Initial collected</dt><dd>{initialPayment ? money(initialPaymentPaise) : "Not recorded"}</dd></div><div><dt>Remaining commitment</dt><dd>{agreedFee ? money(balancePaise) : "Enter agreed fee"}</dd></div><div><dt>Plan</dt><dd>{paymentPlan === "emi" ? "Monthly EMI" : "Full payment"}</dd></div></dl><p className="saleSummaryNote">Creating the ticket keeps the initial collection separate and gives Operations the full payment commitment.</p></aside></div>
      <footer className="saleSubmitBar"><div><strong>Ready for Operations</strong><span>Review the learner, agreement, collection, and delivery details before submitting.</span></div><button type="submit">Create Operations ticket</button></footer>
    </form>
  );
}
