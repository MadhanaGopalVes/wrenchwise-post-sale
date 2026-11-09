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

  return <main className="shell historicDataPage">
    <header className="workspaceTitlebar"><div><span className="workspaceOverline">Historic learner release</span><h1>Historic records</h1><p>Create permanent learner tickets from the essential historic facts, then complete the remaining delivery information inside each learner record.</p></div><div className="workspaceActionRow"><a className="button secondary" href="#import-workbook">Import workbook</a><a className="button" href="/tickets">Open learner queue</a></div></header>
    {history.migrationRequired && <p className="notice" role="alert">The historic-data migration still needs to be run in Neon. You can download the template and prepare your workbook, but import remains locked until that migration is complete.</p>}
    <section className="historicGuidance historicCommandStrip" aria-label="Historic record release"><div><span>Stage records</span><strong>01</strong><p>Upload rows or add one learner without creating a ticket.</p></div><div><span>Check baseline facts</span><strong>02</strong><p>Name, email, programme, fee, and lifecycle facts are checked. Future onboarding and dropped-off records do not need a batch.</p></div><div><span>Create learner ticket</span><strong>03</strong><p>The ticket is permanent and unassigned; Operations completes only the applicable pending details from its Historic completion strip.</p></div></section>
    <HistoricReviewDesk />
    <section className="formCard historicOwnershipPanel">
      <div className="workspaceSectionHeading"><div><span className="sectionLabel">Ownership continuity</span><h2>Former Sales staff</h2><p>Former staff never receive a login, notification, or new task. Their original ownership remains visible; current recovery routes to an active Sales Manager.</p></div><span className="tableCount">{formerStaff.length}</span></div>
      {query.ownershipError && <p className="error">{query.ownershipError}</p>}{query.ownershipSaved && <p className="notice">Former Sales staff member saved.</p>}
      <form action={addFormerSalesMember} className="workItemForm"><label>Full name<input name="fullName" required maxLength={120} placeholder="Example: Priya Sharma" /></label><label>Historic Sales email<input name="email" type="email" required maxLength={254} placeholder="priya@example.com" /></label><label>Departure date <small>(optional)</small><input name="departedAt" type="date" /></label><button type="submit">Save former Sales staff</button></form>
      {formerStaff.length > 0 && <div className="tableScroll"><table><thead><tr><th>Original Sales person</th><th>Historic email</th><th>Departure date</th></tr></thead><tbody>{formerStaff.map((member) => <tr key={member.id}><td>{member.fullName}</td><td>{member.email}</td><td>{member.departedAt || "Not recorded"}</td></tr>)}</tbody></table></div>}
    </section>
    <div id="import-workbook"><HistoricImportWorkspace /></div>
    {history.imports.length > 0 && <section className="tablePanel historicAuditPanel"><div className="tableHeading"><div><span className="sectionLabel">Audit history</span><h2>Completed imports</h2><p>Every completed workbook remains traceable to its import reference and operator.</p></div><span className="tableCount">{history.imports.length}</span></div><div className="tableScroll"><table><thead><tr><th>Import</th><th>Workbook</th><th>Learners</th><th>Paid collections</th><th>Imported by</th><th>Date</th></tr></thead><tbody>{history.imports.map((item) => <tr key={item.id}><td>{item.id}</td><td>{item.sourceFilename}</td><td>{item.learnerCount}</td><td>{item.collectionCount}</td><td>{item.importedBy}</td><td>{new Date(item.importedAt).toLocaleDateString("en-IN")}</td></tr>)}</tbody></table></div></section>}
  </main>;
}
