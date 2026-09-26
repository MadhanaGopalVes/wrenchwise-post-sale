"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { createUser, readSession } from "@/lib/auth";
import { isRole } from "@/lib/roles";

export async function addUser(formData: FormData) {
  const admin = await readSession((await cookies()).get("ww_session")?.value);
  if (!admin || admin.role !== "admin") redirect("/dashboard");
  const role = String(formData.get("role") ?? "");
  if (!isRole(role)) redirect("/admin/users?error=invalid-role");
  try {
    await createUser({ email: String(formData.get("email") ?? ""), fullName: String(formData.get("fullName") ?? ""), password: String(formData.get("password") ?? ""), role, managerEmail: String(formData.get("managerEmail") ?? "") });
  } catch (error) {
    redirect(`/admin/users?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to add user.")}`);
  }
  redirect("/admin/users?success=created");
}
