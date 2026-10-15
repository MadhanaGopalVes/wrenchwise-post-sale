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
      <header className="topbar"><div><p className="eyebrow">Sales intake</p><h1>Submit a closed sale</h1><p className="muted">A structured submission creates an Operations ticket immediately.</p></div><a className="button secondary" href="/dashboard">Back to dashboard</a></header>
      <section className="card formCard">
        {error && <p className="error">{error}</p>}
        <SaleForm />
      </section>
    </main>
  );
}
