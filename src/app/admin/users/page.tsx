import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { addUser } from "@/app/admin/users/actions";
import { listUsers, readSession } from "@/lib/auth";
import { labelForRole } from "@/lib/roles";

type UsersPageProps = { searchParams: Promise<{ error?: string; success?: string }> };

export default async function UsersPage({ searchParams }: UsersPageProps) {
  const admin = await readSession((await cookies()).get("ww_session")?.value);
  if (!admin) redirect("/login");
  if (admin.role !== "admin") redirect("/dashboard");
  const { error, success } = await searchParams;
  const users = await listUsers();
  const salesManagers = users.filter((user) => user.role === "sales_manager");
  const opsManagers = users.filter((user) => user.role === "ops_manager");
  return (
    <main className="shell"><header className="topbar"><div><p className="eyebrow">Administrator</p><h1>Team access</h1><p className="muted">Create Sales and Operations accounts without Supabase or email invites.</p></div><a className="button secondary" href="/dashboard">Back to dashboard</a></header>
      <section className="detailGrid"><article className="card formCard"><h2>Add team member</h2>{error && <p className="error">{error}</p>}{success && <p className="notice">Access created. Share the login details securely.</p>}<form action={addUser}><label>Full name<input name="fullName" required /></label><label>Company email<input name="email" type="email" required /></label><label>Temporary password<input name="password" type="password" minLength={8} autoComplete="new-password" required /></label><label>Role<select name="role" defaultValue="sales_associate"><option value="sales_manager">Sales Manager — one per team</option><option value="sales_associate">Sales Associate — own tickets</option><option value="ops_manager">Operations Manager — all tickets</option><option value="ops_associate">Operations Associate — round-robin tickets</option><option value="management">Management — read-only workspace</option></select></label><label>Manager (required for Associates)<select name="managerEmail" defaultValue=""><option value="">Select if this is an Associate</option>{salesManagers.map((manager) => <option value={manager.email} key={manager.email}>Sales Manager: {manager.fullName}</option>)}{opsManagers.map((manager) => <option value={manager.email} key={manager.email}>Operations Manager: {manager.fullName}</option>)}</select></label><button type="submit">Create access</button></form></article><article className="card detailCard"><h2>Current access</h2><div className="userList">{users.map((user) => <div className="userRow" key={user.email}><strong>{user.fullName}</strong><span>{user.email}</span><em>{labelForRole(user.role)}{user.managerEmail ? ` · reports to ${user.managerEmail}` : ""}</em></div>)}</div></article></section>
    </main>
  );
}
