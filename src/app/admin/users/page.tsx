import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { addUser, editUser, removeUser, resendInvite } from "@/app/admin/users/actions";
import { listUsers, readSession } from "@/lib/auth";
import { canManageOperationsTeam, labelForRole } from "@/lib/roles";
import { hasZohoConnection } from "@/lib/zoho";

type UsersPageProps = { searchParams: Promise<{ error?: string; emailError?: string; success?: string }> };

export default async function UsersPage({ searchParams }: UsersPageProps) {
  const admin = await readSession((await cookies()).get("ww_session")?.value);
  if (!admin) redirect("/login");
  if (!canManageOperationsTeam(admin.role)) redirect("/dashboard");

  const { error, emailError, success } = await searchParams;
  const users = await listUsers({ includeInactive: true });
  const operationsManager = admin.role === "ops_manager";
  const managedUsers = operationsManager ? users.filter((user) => user.role === "ops_associate" && user.managerEmail === admin.email) : users;
  const zohoConnections = new Map(await Promise.all(users.map(async (user) => [user.email, await hasZohoConnection(user.email)] as const)));
  const salesManagers = users.filter((user) => user.active && user.role === "sales_manager");
  const opsManagers = users.filter((user) => user.active && user.role === "ops_manager");
  const activeUsers = managedUsers.filter((user) => user.active);
  const inactiveUsers = managedUsers.filter((user) => !user.active);
  const connectedUsers = activeUsers.filter((user) => user.role === "admin" || zohoConnections.get(user.email));

  return (
    <main className="shell teamAccessWorkspace">
      <header className="workspaceTitlebar">
        <div>
          <span className="workspaceOverline">{operationsManager ? "Operations team" : "Organisation control"}</span>
          <h1>Team & roles</h1>
          <p>{operationsManager ? "Manage your Operations Associates and keep their account setup visible." : "Create company access, maintain reporting lines, and keep setup status clear without exposing passwords."}</p>
        </div>
        <div className="workspaceActionRow"><a className="button secondary" href="/admin/integrations">Connections</a><a className="button" href="/dashboard">Open organisation control</a></div>
      </header>
      <section className="teamAccessMetrics teamAccessCommandStrip" aria-label="Team access summary"><div><span>Active access</span><strong>{activeUsers.length}</strong><small>team members in this scope</small></div><div><span>Mailbox setup</span><strong>{connectedUsers.length}</strong><small>Zoho-ready or shared mailbox</small></div><div><span>Inactive access</span><strong>{inactiveUsers.length}</strong><small>restorable company accounts</small></div></section>
      <section className="teamAccessGrid">
        <article className="formCard teamInvitePanel">
          <div><span className="sectionLabel">Access setup</span><h2>Add team member</h2><p>Create a company account and send the password-setup link. Administrators never see or store the member’s password.</p></div>
          {error && <p className="error">{error}</p>}
          {emailError && <><p className="error">Access was created, but the invitation email was not sent: {emailError}</p><p className="notice"><a href="/api/zoho/connect?returnTo=/admin/users">Connect the Operations Zoho mailbox</a>, then use <strong>Send setup link</strong> beside the member below. Their access is already created and no password is stored by Admin.</p></>}
          {success && <p className="notice">{success === "resent" ? "A fresh password setup link was sent." : success === "updated" ? "Team access updated." : success === "removed" ? "Team access removed; ticket history was preserved." : success === "restored" ? "Access restored and a fresh setup link sent." : "Access created and password setup link sent."}</p>}
          <form action={addUser} className="teamInviteForm">
            <label>Full name<input name="fullName" required /></label>
            <label>Company email<input name="email" type="email" placeholder="name@wrench-wise.com" title="Team access is limited to @wrench-wise.com company emails" required /></label>
            <p className="fieldHint">Only active <strong>@wrench-wise.com</strong> company accounts can receive portal access.</p>
            {operationsManager ? <><input type="hidden" name="role" value="ops_associate" /><p className="notice">This account will be an Operations Associate reporting to you.</p></> : <>
              <label>Role<select name="role" defaultValue="sales_associate"><option value="sales_manager">Sales Manager: one per team</option><option value="sales_associate">Sales Associate: own tickets</option><option value="ops_manager">Operations Manager: all tickets</option><option value="ops_associate">Operations Associate: round-robin tickets</option><option value="management">Management: read-only workspace</option></select></label>
              <label>Manager (required for Associates)<select name="managerEmail" defaultValue=""><option value="">Select if this is an Associate</option>{salesManagers.map((manager) => <option value={manager.email} key={manager.email}>Sales Manager: {manager.fullName}</option>)}{opsManagers.map((manager) => <option value={manager.email} key={manager.email}>Operations Manager: {manager.fullName}</option>)}</select></label>
            </>}
            <button type="submit">Create access and send setup link</button>
          </form>
          <p className="notice">{operationsManager ? "Only your active Operations Associates are shown and manageable here." : "If an email is shown as inactive, submit that same email here with the correct role and manager to restore it and issue a fresh setup link."}</p>
        </article>
        <article className="teamRegisterPanel">
          <div className="teamRegisterHeading"><div><span className="sectionLabel">Access register</span><h2>{operationsManager ? "My Operations team" : "Current access"}</h2><p>{operationsManager ? "Only your active Operations Associates appear here." : "Status, reporting line, and mailbox setup are shown for every account in scope."}</p></div><span className="tableCount">{managedUsers.length}</span></div>
          <div className="userList teamUserList">
            {managedUsers.map((user) => <div className="userRow" key={user.email}>
              <div className="teamUserIdentity"><strong>{user.fullName}</strong><span>{user.email}</span></div>
              <div className="teamUserRole"><strong>{labelForRole(user.role)}</strong><span>{user.managerEmail ? `Reports to ${user.managerEmail}` : "No manager recorded"}</span></div>
              <div className="teamUserStatus"><span className={`statusPill ${user.active ? "status-onboarded" : "status-pending_clarity"}`}>{user.active ? "Active" : "Inactive"}</span><small>{user.active ? user.role === "admin" ? "Zoho shared mailbox" : zohoConnections.get(user.email) ? "Zoho connected" : "Zoho not connected" : "Restore from access setup"}</small></div>
              {user.active && user.role !== "admin" && <details>
                <summary>Edit access</summary>
                <form action={editUser} className="compactForm">
                  <input type="hidden" name="email" value={user.email} />
                  <label>Full name<input name="fullName" defaultValue={user.fullName} required /></label>
                  {operationsManager ? <><input type="hidden" name="role" value="ops_associate" /><p className="notice">Role and manager are fixed to protect team access boundaries.</p></> : <>
                    <label>Role<select name="role" defaultValue={user.role}><option value="sales_manager">Sales Manager</option><option value="sales_associate">Sales Associate</option><option value="ops_manager">Operations Manager</option><option value="ops_associate">Operations Associate</option><option value="management">Management</option></select></label>
                    <label>Manager<select name="managerEmail" defaultValue={user.managerEmail ?? ""}><option value="">None</option>{salesManagers.map((manager) => <option value={manager.email} key={manager.email}>Sales Manager: {manager.fullName}</option>)}{opsManagers.map((manager) => <option value={manager.email} key={manager.email}>Operations Manager: {manager.fullName}</option>)}</select></label>
                  </>}
                  <button type="submit">Save changes</button>
                </form>
                <div className="rowActions">
                  <form action={resendInvite}><input type="hidden" name="email" value={user.email} /><button className="secondary" type="submit">Send setup link</button></form>
                  <form action={removeUser}><input type="hidden" name="email" value={user.email} /><button className="danger" type="submit">Remove access</button></form>
                </div>
              </details>}
            </div>)}
          </div>
        </article>
      </section>
    </main>
  );
}
