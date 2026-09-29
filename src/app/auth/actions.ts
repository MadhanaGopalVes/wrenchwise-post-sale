"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { cookieName, createSession, isConfigured, setupUser, verifyCredentials } from "@/lib/auth";

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) redirect("/login?error=missing");
  const auth = await verifyCredentials(email, password);
  if (!auth) redirect("/login?error=invalid");
  (await cookies()).set(cookieName, createSession({ ...auth.user, sessionSecret: auth.sessionSecret }), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 7 * 86400 });
  redirect("/dashboard");
}

export async function setup(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  try { await setupUser(email, password); } catch { redirect("/setup?error=unavailable"); }
  redirect("/login?success=setup");
}

export async function logout() {
  (await cookies()).delete(cookieName);
  redirect("/login");
}

export async function requireSetup() {
  if (await isConfigured()) redirect("/login");
}
