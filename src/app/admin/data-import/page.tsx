import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { HistoricImportWorkspace } from "@/app/admin/data-import/HistoricImportWorkspace";
import { readSession } from "@/lib/auth";
import { listHistoricImports } from "@/lib/historic-import";

export default async function HistoricDataImportPage() {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");
  const history = await listHistoricImports();
  return <main className="shell"><header className="topbar"><div><p className="eyebrow">Administrator controls</p><h1>Data import</h1><p className="muted">A one-time bridge for verified historic learners and monthly collections. Future learners are created through the normal portal workflow.</p></div><a className="button secondary" href="/dashboard">Back to dashboard</a></header>{history.migrationRequired && <p className="notice">The Data Import migration still needs to be run in Neon. You can download the template and prepare your file now, but importing is locked until the migration is complete.</p>}<HistoricImportWorkspace />{history.imports.length > 0 && <section className="card tablePanel"><div className="tableHeading"><div><p className="eyebrow">Audit history</p><h2>Completed imports</h2></div></div><div className="tableScroll"><table><thead><tr><th>Import</th><th>Workbook</th><th>Learners</th><th>Paid collections</th><th>Imported by</th><th>Date</th></tr></thead><tbody>{history.imports.map((item) => <tr key={item.id}><td>{item.id}</td><td>{item.sourceFilename}</td><td>{item.learnerCount}</td><td>{item.collectionCount}</td><td>{item.importedBy}</td><td>{new Date(item.importedAt).toLocaleDateString("en-IN")}</td></tr>)}</tbody></table></div></section>}</main>;
}
