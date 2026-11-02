"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { createInvitation, createUser, deactivateUserAccess, listUsers, readSession, updateUserAccess } from "@/lib/auth";
import { addFormerSalesStaff } from "@/lib/former-staff";
import { sendZohoEmail } from "@/lib/zoho";
import { canManageOperationsMember, isRole } from "@/lib/roles";
import { reassignOpsTicketsForRemoval } from "@/lib/tickets";

export async function addUser(formData: FormData) {
  const actor = await readSession((await cookies()).get("ww_session")?.value);
  if (!actor || !["admin", "ops_manager"].includes(actor.role)) redirect("/dashboard");
  const requestedRole = String(formData.get("role") ?? "");
  const role = actor.role === "ops_manager" ? "ops_associate" : requestedRole;
  if (!isRole(role) || (actor.role === "ops_manager" && role !== "ops_associate")) redirect("/admin/users?error=invalid-role");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const fullName = String(formData.get("fullName") ?? "").trim();
  let invitationError = "";
  let restored = false;
  try {
    if (actor.role === "ops_manager") {
      const existing = (await listUsers({ includeInactive: true })).find((user) => user.email === email);
      if (existing && existing.role !== "ops_associate") throw new Error("An Operations Manager can restore only a previous Operations Associate account.");
    }
    const created = await createUser({ email, fullName, role, managerEmail: actor.role === "ops_manager" ? actor.email : String(formData.get("managerEmail") ?? "") });
    restored = created.restored;
    const { inviteToken } = created;
    const baseUrl = (process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "https://wrenchwise-post-sale.vercel.app").replace(/\/$/, "");
    const link = `${baseUrl}/invite?email=${encodeURIComponent(email)}&token=${encodeURIComponent(inviteToken)}`;
    try { await sendZohoEmail({ toAddress: email, subject: "Set up your WrenchWise Post-Sale access", bodyHtml: `<p>Hello ${fullName},</p><p>Your WrenchWise Post-Sale account is ready. <a href="${link}">Set your password</a>.</p><p>This link expires in 48 hours.</p>`, files: [] }); }
    catch (error) { invitationError = error instanceof Error ? error.message : "Invitation email could not be sent."; }
  } catch (error) {
    redirect(`/admin/users?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to add user.")}`);
  }
  redirect(invitationError ? `/admin/users?emailError=${encodeURIComponent(invitationError)}` : `/admin/users?success=${restored ? "restored" : "created"}`);
}

export async function resendInvite(formData: FormData) {
  const actor = await readSession((await cookies()).get("ww_session")?.value);
  if (!actor || !["admin", "ops_manager"].includes(actor.role)) redirect("/dashboard");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  try {
    if (actor.role === "ops_manager") {
      const member = (await listUsers()).find((user) => user.email === email && canManageOperationsMember(actor, user));
      if (!member) throw new Error("You can send setup links only to your active Operations Associates.");
    }
    const { inviteToken } = await createInvitation(email);
    const baseUrl = (process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "https://wrenchwise-post-sale.vercel.app").replace(/\/$/, "");
    const link = `${baseUrl}/invite?email=${encodeURIComponent(email)}&token=${encodeURIComponent(inviteToken)}`;
    await sendZohoEmail({ toAddress: email, subject: "Set up your WrenchWise Post-Sale access", bodyHtml: `<p>Your WrenchWise Post-Sale access is ready. <a href="${link}">Set your password</a>.</p><p>This link expires in 48 hours.</p>`, files: [] });
  } catch (error) {
    redirect(`/admin/users?emailError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to send setup link.")}`);
  }
  redirect("/admin/users?success=resent");
}

export async function editUser(formData: FormData) {
  const actor = await readSession((await cookies()).get("ww_session")?.value);
  if (!actor || !["admin", "ops_manager"].includes(actor.role)) redirect("/dashboard");
  const requestedRole = String(formData.get("role") ?? "");
  const role = actor.role === "ops_manager" ? "ops_associate" : requestedRole;
  if (!isRole(role) || role === "admin") redirect("/admin/users?error=invalid-role");
  try {
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    if (actor.role === "ops_manager") {
      const member = (await listUsers()).find((user) => user.email === email && canManageOperationsMember(actor, user));
      if (!member) throw new Error("You can edit only your active Operations Associates.");
    }
    await updateUserAccess({ email, fullName: String(formData.get("fullName") ?? ""), role, managerEmail: actor.role === "ops_manager" ? actor.email : String(formData.get("managerEmail") ?? "") });
  } catch (error) {
    redirect(`/admin/users?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to update access.")}`);
  }
  redirect("/admin/users?success=updated");
}

export async function removeUser(formData: FormData) {
  const actor = await readSession((await cookies()).get("ww_session")?.value);
  if (!actor || !["admin", "ops_manager"].includes(actor.role)) redirect("/dashboard");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  try {
    const member = (await listUsers({ includeInactive: true })).find((user) => user.email === email && user.active);
    if (!member) throw new Error("This team member no longer has portal access.");
    if (actor.role === "ops_manager") {
      const member = (await listUsers()).find((user) => user.email === email && canManageOperationsMember(actor, user));
      if (!member) throw new Error("You can remove access only for your active Operations Associates.");
    }
    await reassignOpsTicketsForRemoval(email, actor.email);
    if (["sales_manager", "sales_associate", "sales"].includes(member.role)) await addFormerSalesStaff({ fullName: member.fullName, email: member.email, departedAt: new Date().toISOString().slice(0, 10) });
    await deactivateUserAccess(email);
  } catch (error) {
    redirect(`/admin/users?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to remove access.")}`);
  }
  redirect("/admin/users?success=removed");
}
