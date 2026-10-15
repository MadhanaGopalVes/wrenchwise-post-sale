import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { hasZohoConnection } from "@/lib/zoho";
import { searchTickets } from "@/lib/tickets";

type SearchPageProps = { searchParams: Promise<{ q?: string }> };

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (user.role !== "admin" && !(await hasZohoConnection(user.email))) redirect("/dashboard?zohoRequired=1");
  const { q = "" } = await searchParams;
  const results = await searchTickets(q, user);
  return <main className="shell"><header className="topbar"><div><p className="eyebrow">Common search</p><h1>Find a customer</h1><p className="muted">Search across every ticket by any part of the name, email, phone, Student ID, or short ticket reference. Results are view-only unless your role owns the work.</p></div><a className="button secondary" href="/dashboard">Back to dashboard</a></header><section className="card formCard"><form method="get"><label>Search<input name="q" defaultValue={q} placeholder="2+ letters, phone, ID, or WW-..." autoFocus /></label><button type="submit">Search</button></form></section>{q && <section className="ticketList searchResults">{results.length ? results.map((ticket) => <a className="card ticketRow" href={`/tickets/${ticket.id}`} key={ticket.id}><div><span className="ticketId">{ticket.reference} · {ticket.studentId}</span><h2>{ticket.studentName}</h2><p className="muted">{ticket.email} · {ticket.phone}</p></div><div className="ticketMeta"><strong>{ticket.program}</strong><span>{ticket.opsOwnerEmail || "Unassigned"}</span></div></a>) : <section className="card empty"><h2>No matching customer</h2><p className="muted">Try two or more letters, part of a name/email, phone number, Student ID, or ticket reference.</p></section>}</section>}</main>;
}
