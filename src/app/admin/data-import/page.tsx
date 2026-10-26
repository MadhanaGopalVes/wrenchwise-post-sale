import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { addFormerSalesMember } from "@/app/admin/data-import/actions";
import { HistoricReviewDesk } from "@/app/admin/data-import/HistoricReviewDesk";
import { HistoricImportWorkspace } from "@/app/admin/data-import/HistoricImportWorkspace";
import { readSession } from "@/lib/auth";
import { listFormerStaff } from "@/lib/former-staff";
import { listHistoricImports } from "@/lib/historic-import";

type PageProps = { searchParams: Promise<{ ownershipError?: string; ownershipSaved?: string }> };

export default async function HistoricDataImportPage({ searchParams }: PageProps) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (!["admin", "ops_manager"].includes(user.role)) redirect("/dashboard");
  const [history, formerStaff, query] = await Promise.all([listHistoricImports(), listFormerStaff(), searchParams]);

  return <main className="shell">
    <header className="topbar"><div><p className="eyebrow">Historic learner controls</p><h1>Data import</h1><p className="muted">Preserve original ownership while routing all current work to active WrenchWise staff.</p></div><a className="button secondary" href="/tickets">Back to Operations queue</a></header>
    {history.migrationRequired && <p className="notice">The Data Import migration still needs to be run in Neon. You can download the template and prepare your file now, but importing is locked until the migration is complete.</p>}
    <section className="card formCard">
      <div className="workspaceSectionHeading"><div><p className="eyebrow">Ownership continuity</p><h2>Former Sales staff</h2><p>Former staff never receive a login, notification, or new task. Their original ownership remains visible on imported learner records; an active Sales Manager becomes the current Sales recovery owner. A blank Operations Owner email goes to the Operations Manager’s Unassigned tickets view.</p></div></div>
      {query.ownershipError && <p className="error">{query.ownershipError}</p>}{query.ownershipSaved && <p className="notice">Former Sales staff member saved.</p>}
      <form action={addFormerSalesMember} className="workItemForm"><label>Full name<input name="fullName" required maxLength={120} placeholder="Example: Priya Sharma" /></label><label>Historic Sales email<input name="email" type="email" required maxLength={254} placeholder="priya@example.com" /></label><label>Departure date <small>(optional)</small><input name="departedAt" type="date" /></label><button type="submit">Save former Sales staff</button></form>
      {formerStaff.length > 0 && <div className="tableScroll"><table><thead><tr><th>Original Sales person</th><th>Historic email</th><th>Departure date</th></tr></thead><tbody>{formerStaff.map((member) => <tr key={member.id}><td>{member.fullName}</td><td>{member.email}</td><td>{member.departedAt || "Not recorded"}</td></tr>)}</tbody></table></div>}
    </section>
    <HistoricReviewDesk />
    <HistoricImportWorkspace />
    {history.imports.length > 0 && <section className="card tablePanel"><div className="tableHeading"><div><p className="eyebrow">Audit history</p><h2>Completed imports</h2></div></div><div className="tableScroll"><table><thead><tr><th>Import</th><th>Workbook</th><th>Learners</th><th>Paid collections</th><th>Imported by</th><th>Date</th></tr></thead><tbody>{history.imports.map((item) => <tr key={item.id}><td>{item.id}</td><td>{item.sourceFilename}</td><td>{item.learnerCount}</td><td>{item.collectionCount}</td><td>{item.importedBy}</td><td>{new Date(item.importedAt).toLocaleDateString("en-IN")}</td></tr>)}</tbody></table></div></section>}
  </main>;
}
