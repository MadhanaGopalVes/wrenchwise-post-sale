"use client";

import { useState } from "react";

import { submitSale } from "@/app/sales/actions";
import { programs } from "@/lib/programs";

const money = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;

export function SaleForm() {
  const [programKey, setProgramKey] = useState<string>(programs[0].key);
  const [agreedFee, setAgreedFee] = useState("");
  const [paymentPlan, setPaymentPlan] = useState<"full_payment" | "emi">("full_payment");
  const program = programs.find((item) => item.key === programKey) ?? programs[0];
  const agreedPaise = Math.round(Number(agreedFee || 0) * 100);
  const discountPaise = program.feePaise - agreedPaise;
  const discountLabel = !agreedFee ? "Enter agreed fee" : discountPaise >= 0 ? money(discountPaise) : "Agreed fee exceeds program fee";
  return (
    <form action={submitSale}>
      <div className="formGrid">
        <label>Student name<input name="studentName" required /></label>
        <label>Email ID<input name="email" type="email" required /></label>
        <label>Phone number<input name="phone" required /></label>
        <label>Program<select name="programKey" value={programKey} onChange={(event) => setProgramKey(event.target.value)} required>{programs.map((item) => <option value={item.key} key={item.key}>{item.name}</option>)}</select></label>
        <label>Program fee (catalog)<input value={money(program.feePaise)} readOnly /></label>
        <label>Agreed fee / discounted price (₹)<input name="agreedPrice" type="number" min="0.01" step="0.01" value={agreedFee} onChange={(event) => setAgreedFee(event.target.value)} required /></label>
        <label>Discount amount (auto)<input value={discountLabel} readOnly /></label>
        <label>Initial payment (₹)<input name="initialPayment" type="number" min="0" step="0.01" /></label>
        <label>Payment ID / receipt reference<input name="paymentId" /></label>
        <label>Payment plan<select name="paymentPlanType" value={paymentPlan} onChange={(event) => setPaymentPlan(event.target.value as "full_payment" | "emi")}><option value="full_payment">Full payment</option><option value="emi">Monthly EMI</option></select></label>
        {paymentPlan === "emi" && <><label>Regular monthly EMI (₹)<input name="monthlyEmi" type="number" min="0.01" step="0.01" required /><small>The final EMI is adjusted automatically so any custom month count reconciles exactly.</small></label><label>EMI tenure (months)<input name="emiTenure" type="number" min="1" max="120" required /><small>Choose the agreed custom tenure, such as 5, 7, 11, 14, or 18 months.</small></label><label>First EMI month<input name="emiStartsOn" type="date" required /></label></>}
        <label>Batch / timing expectations<input name="batchTiming" required /></label>
        <label>Prerequisite confirmation<input name="prerequisiteConfirmation" required /></label>
      </div>
      <label>Special case / instructions<textarea name="specialInstructions" rows={3} /></label>
      <label>Trainer / faculty expectations<textarea name="trainerExpectations" rows={3} /></label>
      <button type="submit">Create Operations ticket</button>
    </form>
  );
}
