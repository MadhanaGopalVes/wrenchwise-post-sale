"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

import { submitSale } from "@/app/sales/actions";
import { programs } from "@/lib/programs";

const money = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;

function SubmitTicketButton() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending}>{pending ? "Creating learner ticket…" : "Create Operations ticket"}</button>;
}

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
  const agreedFeeState = !agreedFee ? "Awaiting agreement" : discountPaise >= 0 ? `₹${(discountPaise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })} below catalog` : "Above catalog price";

  return <form action={submitSale} className="saleIntakeForm">
    <div className="saleIntakeProgress" aria-label="Handover steps"><span className="is-current"><b>01</b> Learner</span><span><b>02</b> Agreement</span><span><b>03</b> Collection</span><span><b>04</b> Delivery</span></div>
    <div className="saleIntakeLayout"><div className="saleIntakeSections">
      <section className="saleFormSection" aria-labelledby="learner-details"><header><span>01</span><div><h2 id="learner-details">Learner details</h2><p>The learner record Operations will own after submission.</p></div></header><div className="saleFormGrid"><label>Student name<input name="studentName" autoComplete="name" required /></label><label>Company email<input name="email" type="email" autoComplete="email" required /></label><label>Phone number<input name="phone" inputMode="tel" autoComplete="tel" required /></label></div></section>
      <section className="saleFormSection" aria-labelledby="course-agreement"><header><span>02</span><div><h2 id="course-agreement">Course agreement</h2><p>Select the programme or bundle exactly as it was sold, then capture the agreed course fee.</p></div></header><div className="saleFormGrid"><label className="saleFormWide">Programme or bundle<select name="programKey" value={programKey} onChange={(event) => setProgramKey(event.target.value)} required>{programs.map((item) => <option value={item.key} key={item.key}>{item.name}</option>)}</select><small>This entitlement follows the learner into their ticket and learning access.</small></label><div className="saleReadout"><span>Catalog fee</span><strong>{money(program.feePaise)}</strong></div><label>Agreed fee (₹)<input name="agreedPrice" type="number" min="0.01" step="0.01" value={agreedFee} onChange={(event) => setAgreedFee(event.target.value)} required /><small>{agreedFeeState}</small></label></div></section>
      <section className="saleFormSection saleCollectionSection" aria-labelledby="collection-commitment"><header><span>03</span><div><h2 id="collection-commitment">Collection commitment</h2><p>Initial Payment is sales admission cash. EMI is only the remaining contractual learner commitment.</p></div></header><div className="saleFormGrid"><label>Initial Payment received (₹)<input name="initialPayment" type="number" min="0" step="0.01" value={initialPayment} onChange={(event) => setInitialPayment(event.target.value)} /><small>Captured separately from all EMI payments.</small></label><label>Receipt / payment reference<input name="paymentId" /><small>Optional, but useful for finance reconciliation.</small></label><div className="saleReadout"><span>Remaining agreement</span><strong>{agreedFee ? money(balancePaise) : "—"}</strong><small>Calculated from agreed fee less Initial Payment.</small></div><fieldset className="salePlanChoice"><legend>Remaining payment plan</legend><label><input type="radio" name="paymentPlanType" value="full_payment" checked={paymentPlan === "full_payment"} onChange={() => setPaymentPlan("full_payment")} /> Full payment</label><label><input type="radio" name="paymentPlanType" value="emi" checked={paymentPlan === "emi"} onChange={() => setPaymentPlan("emi")} /> Monthly EMI</label></fieldset>{paymentPlan === "emi" && <div className="saleEmiFields"><label>Regular monthly EMI (₹)<input name="monthlyEmi" type="number" min="0.01" step="0.01" required /><small>The final EMI is calculated from the agreement.</small></label><label>EMI tenure (months)<input name="emiTenure" type="number" min="1" max="120" required /><small>Contractual duration: 1–120 months.</small></label><label>First EMI month<input name="emiStartsOn" type="date" required /></label></div>}</div></section>
      <section className="saleFormSection" aria-labelledby="delivery-handover"><header><span>04</span><div><h2 id="delivery-handover">Delivery handover</h2><p>Give Operations the practical context they need without creating a second ticket.</p></div></header><div className="saleFormGrid"><label>Batch / timing expectations<input name="batchTiming" required /></label><label>Prerequisite confirmation<input name="prerequisiteConfirmation" required /></label><label className="saleFormWide">Special case / instructions<textarea name="specialInstructions" rows={3} /></label><label className="saleFormWide">Trainer / faculty expectations<textarea name="trainerExpectations" rows={3} /></label></div></section>
    </div><aside className="saleHandoverSummary" aria-label="Operations handover preview"><div className="saleSummaryHeading"><span>Handover preview</span><h2>What Operations receives</h2><p>This preview updates only from information entered above.</p></div><dl><div><dt>Programme</dt><dd>{program.name}</dd></div><div><dt>Agreement</dt><dd>{agreedFee ? money(agreedPaise) : "Awaiting fee"}</dd></div><div><dt>Initial Payment</dt><dd>{initialPayment ? money(initialPaymentPaise) : "Not recorded"}</dd></div><div><dt>Remaining</dt><dd>{agreedFee ? money(balancePaise) : "Awaiting fee"}</dd></div><div><dt>Collection plan</dt><dd>{paymentPlan === "emi" ? "Contractual monthly EMI" : "Full payment"}</dd></div><div><dt>Ticket handover</dt><dd>Operations queue</dd></div></dl><p className="saleSummaryNote">Initial Payment is visible as a Sales record. If EMI is selected, Operations receives the agreed schedule — not an adjustable rolling balance.</p></aside></div>
    <footer className="saleSubmitBar"><div><strong>Ready to create the learner ticket</strong><span>Submission creates one Operations ticket with the learner, programme, payment commitment, and delivery handover.</span></div><SubmitTicketButton /></footer>
  </form>;
}
