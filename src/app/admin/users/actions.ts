"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { createInvitation, createUser, deactivateUserAccess, readSession, updateUserAccess } from "@/lib/auth";
import { sendZohoEmail } from "@/lib/zoho";
import { isRole } from "@/lib/roles";
import { reassignOpsTicketsForRemoval } from "@/lib/tickets";

export async function addUser(formData: FormData) {
  const admin = await readSession((await cookies()).get("ww_session")?.value);
  if (!admin || admin.role !== "admin") redirect("/dashboard");
  const role = String(formData.get("role") ?? "");
  if (!isRole(role)) redirect("/admin/users?error=invalid-role");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const fullName = String(formData.get("fullName") ?? "").trim();
  let invitationError = "";
  let restored = false;
  try {
    const created = await createUser({ email, fullName, role, managerEmail: String(formData.get("managerEmail") ?? "") });
    restored = created.restored;
    const { inviteToken } = created;
    const baseUrl = (process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "https://wrenchwise-post-sale.vercel.app").replace(/\/$/, "");
    const link = `${baseUrl}/set-password?email=${encodeURIComponent(email)}&token=${encodeURIComponent(inviteToken)}`;
    try { await sendZohoEmail({ toAddress: email, subject: "Set up your WrenchWise Post-Sale access", bodyHtml: `<p>Hello ${fullName},</p><p>Your WrenchWise Post-Sale account is ready. <a href="${link}">Set your password</a>.</p><p>This link expires in 48 hours.</p>`, files: [] }); }
    catch (error) { invitationError = error instanceof Error ? error.message : "Invitation email could not be sent."; }
  } catch (error) {
    redirect(`/admin/users?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to add user.")}`);
  }
  redirect(invitationError ? `/admin/users?emailError=${encodeURIComponent(invitationError)}` : `/admin/users?success=${restored ? "restored" : "created"}`);
}

export async function resendInvite(formData: FormData) {
  const admin = await readSession((await cookies()).get("ww_session")?.value);
  if (!admin || admin.role !== "admin") redirect("/dashboard");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  try {
    const { inviteToken } = await createInvitation(email);
    const baseUrl = (process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "https://wrenchwise-post-sale.vercel.app").replace(/\/$/, "");
    const link = `${baseUrl}/set-password?email=${encodeURIComponent(email)}&token=${encodeURIComponent(inviteToken)}`;
    await sendZohoEmail({ toAddress: email, subject: "Set up your WrenchWise Post-Sale access", bodyHtml: `<p>Your WrenchWise Post-Sale access is ready. <a href="${link}">Set your password</a>.</p><p>This link expires in 48 hours.</p>`, files: [] });
  } catch (error) {
    redirect(`/admin/users?emailError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to send setup link.")}`);
  }
  redirect("/admin/users?success=resent");
}

export async function editUser(formData: FormData) {
  const admin = await readSession((await cookies()).get("ww_session")?.value);
  if (!admin || admin.role !== "admin") redirect("/dashboard");
  const role = String(formData.get("role") ?? "");
  if (!isRole(role) || role === "admin") redirect("/admin/users?error=invalid-role");
  try {
    await updateUserAccess({ email: String(formData.get("email") ?? ""), fullName: String(formData.get("fullName") ?? ""), role, managerEmail: String(formData.get("managerEmail") ?? "") });
  } catch (error) {
    redirect(`/admin/users?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to update access.")}`);
  }
  redirect("/admin/users?success=updated");
}

export async function removeUser(formData: FormData) {
  const admin = await readSession((await cookies()).get("ww_session")?.value);
  if (!admin || admin.role !== "admin") redirect("/dashboard");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  try {
    await reassignOpsTicketsForRemoval(email, admin.email);
    await deactivateUserAccess(email);
  } catch (error) {
    redirect(`/admin/users?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to remove access.")}`);
  }
  redirect("/admin/users?success=removed");
}
