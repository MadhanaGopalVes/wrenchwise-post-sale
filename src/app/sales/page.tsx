import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { SaleForm } from "@/app/sales/SaleForm";
import { readSession } from "@/lib/auth";
import { hasZohoConnection } from "@/lib/zoho";
import { canSubmitSales } from "@/lib/roles";

type SalesPageProps = { searchParams: Promise<{ error?: string }> };

export default async function SalesPage({ searchParams }: SalesPageProps) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (user.role !== "admin" && !(await hasZohoConnection(user.email))) redirect("/dashboard?zohoRequired=1");
  if (!canSubmitSales(user.role)) redirect("/dashboard");
  const { error } = await searchParams;
  return (
    <main className="shell">
      <header className="topbar salesIntakeHeader"><div><p className="salesKicker">New enrolment</p><h1>Create an Operations handover</h1><p className="muted">Confirm the learner, agreement, collection commitment, readiness conversation, and delivery context once. The handover enters the Onboarding Queue; its assigned Operations Agent creates the live learner ticket after beginning onboarding.</p></div><a className="button secondary" href="/dashboard">Back to Operations Home</a></header>
      <section className="salesIntakeShell">
        {error && <p className="error">{error}</p>}
        <SaleForm />
      </section>
    </main>
  );
}
