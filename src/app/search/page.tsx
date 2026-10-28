import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { searchTickets, type TicketStatus } from "@/lib/tickets";

type SearchPageProps = { searchParams: Promise<{ q?: string }> };

const statusLabels: Record<TicketStatus, string> = {
  new: "New",
  onboarded: "Onboarded",
  future_onboarding: "Future onboarding",
  pending_clarity: "Needs clarity",
  dropped_off: "Dropped off",
};

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  const { q = "" } = await searchParams;
  const query = q.trim();
  const results = await searchTickets(query, user);

  return (
    <main className="shell searchWorkspace">
      <header className="searchHero">
        <div>
          <p className="searchKicker">Learner directory</p>
          <h1>Find a learner record</h1>
          <p>Search the learner records you are authorised to view, then open the ticket with the full operational history.</p>
        </div>
        <a className="button secondary" href="/tickets">Open learner queue</a>
      </header>

      <section className="searchPanel" aria-labelledby="search-heading">
        <div>
          <h2 id="search-heading">Search learner records</h2>
          <p>Use a name, company email, phone number, Student ID, or WrenchWise ticket reference.</p>
        </div>
        <form method="get" role="search" className="learnerSearchForm">
          <label htmlFor="learner-search">Search term</label>
          <div>
            <input id="learner-search" name="q" defaultValue={query} placeholder="Name, email, phone, ID, or WW-..." autoFocus />
            <button type="submit">Search</button>
          </div>
        </form>
      </section>

      {query ? (
        <section className="searchResultPanel" aria-labelledby="search-results-heading">
          <header className="searchResultHeader">
            <div>
              <p className="searchKicker">Search results</p>
              <h2 id="search-results-heading">{results.length} {results.length === 1 ? "learner record" : "learner records"} for “{query}”</h2>
            </div>
            <p>Open a record to review its learner brief, messages, delivery, collections, and learning status.</p>
          </header>

          {results.length ? (
            <div className="learnerSearchList">
              {results.map((ticket) => (
                <a className="learnerSearchRow" href={`/tickets/${ticket.id}`} key={ticket.id}>
                  <div className="learnerSearchIdentity">
                    <span className="learnerMonogram" aria-hidden="true">{ticket.studentName.slice(0, 2).toUpperCase()}</span>
                    <div>
                      <h3>{ticket.studentName}</h3>
                      <p>{ticket.reference} · {ticket.studentId}</p>
                    </div>
                  </div>
                  <div className="learnerSearchProgram">
                    <span>Programme</span>
                    <strong>{ticket.program}</strong>
                  </div>
                  <div className="learnerSearchContact">
                    <span>Contact</span>
                    <strong>{ticket.email || "Email not recorded"}</strong>
                    <small>{ticket.phone || "Phone not recorded"}</small>
                  </div>
                  <div className="learnerSearchState">
                    <span className={`statusBadge status-${ticket.status}`}>{statusLabels[ticket.status]}</span>
                    <small>{ticket.opsOwnerEmail || "Unassigned"}</small>
                  </div>
                  <span className="learnerSearchOpen">Open record <span aria-hidden="true">→</span></span>
                </a>
              ))}
            </div>
          ) : (
            <div className="searchEmptyState">
              <h3>No authorised learner record matches “{query}”</h3>
              <p>Try a shorter part of the name, the learner’s email address, digits from their phone number, Student ID, or the ticket reference.</p>
            </div>
          )}
        </section>
      ) : (
        <section className="searchEmptyState searchReadyState" aria-labelledby="directory-ready-heading">
          <p className="searchKicker">Ready when you are</p>
          <h2 id="directory-ready-heading">Start with the detail you have</h2>
          <p>The directory searches name, email, phone, Student ID, and ticket reference together. Results remain limited to records your role is permitted to view.</p>
        </section>
      )}
    </main>
  );
}
