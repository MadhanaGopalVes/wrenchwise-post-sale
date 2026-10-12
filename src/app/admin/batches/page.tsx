import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { addBatch, archiveBatchAction } from "@/app/admin/batches/actions";
import { readSession } from "@/lib/auth";
import { listBatches } from "@/lib/batches";
import { getProgram, programs } from "@/lib/programs";

export default async function BatchesPage({ searchParams }: { searchParams: Promise<{ error?: string; success?: string }> }) {
  const admin = await readSession((await cookies()).get("ww_session")?.value);
  if (!admin) redirect("/login");
  if (admin.role !== "admin") redirect("/dashboard");
  const { error, success } = await searchParams;
  const batches = await listBatches(undefined, true);
  return <main className="shell"><header className="topbar"><div><p className="eyebrow">Administrator</p><h1>Program batches</h1><p className="muted">Create the available learner batches for each course.</p></div><a className="button secondary" href="/dashboard">Back to dashboard</a></header><section className="detailGrid"><article className="card formCard"><h2>Create batch</h2>{error && <p className="error">{error}</p>}{success && <p className="notice">{success === "archived" ? "Batch archived." : "Batch created."}</p>}<form action={addBatch}><label>Program<select name="programKey" required defaultValue=""><option value="" disabled>Select course</option>{programs.map((program) => <option key={program.key} value={program.key}>{program.name}</option>)}</select></label><label>Batch name<input name="name" placeholder="Example: AIML October 2026" required /></label><label>Delivery mode<select name="mode" defaultValue="online"><option value="online">Online</option><option value="offline">Offline</option></select></label><label>Schedule<select name="schedule" defaultValue="morning"><option value="morning">Morning</option><option value="evening">Evening</option></select></label><button type="submit">Create batch</button></form></article><article className="card detailCard"><h2>Available batches</h2>{batches.length === 0 ? <p className="muted">No batches created yet.</p> : <div className="batchList">{batches.map((batch) => <div className="batchRow" key={batch.id}><div><strong>{batch.name}</strong><span>{getProgram(batch.programKey)?.name ?? batch.programKey}</span><em>{batch.mode === "online" ? "Online" : "Offline"} · {batch.schedule === "morning" ? "Morning" : "Evening"} · {batch.active ? "Active" : "Archived"}</em></div>{batch.active && <form action={archiveBatchAction}><input type="hidden" name="id" value={batch.id} /><button className="secondary" type="submit">Archive</button></form>}</div>)}</div>}</article></section></main>;
}
