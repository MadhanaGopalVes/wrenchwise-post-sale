"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { completeInvitation, cookieName, createSession, isConfigured, readPasswordSetupSession, sessionMaxAgeSeconds, setupUser, verifyCredentials } from "@/lib/auth";
import { assertLoginAllowed, clearLoginFailures, loginRateLimitKeys, LoginRateLimitError, recordLoginFailure } from "@/lib/login-rate-limit";

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) redirect("/login?error=missing");
  const requestHeaders = await headers();
  const ipAddress = requestHeaders.get("x-vercel-forwarded-for") ?? requestHeaders.get("x-forwarded-for")?.split(",")[0] ?? "unknown";
  const keys = loginRateLimitKeys(email, ipAddress);
  try { await assertLoginAllowed(keys); }
  catch (error) { redirect(`/login?error=${error instanceof LoginRateLimitError ? "throttled" : "invalid"}`); }
  const auth = await verifyCredentials(email, password);
  if (!auth) { await recordLoginFailure(keys); redirect("/login?error=invalid"); }
  await clearLoginFailures(keys);
  (await cookies()).set(cookieName, createSession({ ...auth.user, sessionSecret: auth.sessionSecret }), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: sessionMaxAgeSeconds, priority: "high" });
  redirect("/dashboard");
}

export async function setup(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  try { await setupUser(email, password); } catch { redirect("/setup?error=unavailable"); }
  redirect("/login?success=setup");
}

export async function setPassword(formData: FormData) {
  const invitation = await readPasswordSetupSession((await cookies()).get("ww_password_setup")?.value);
  const password = String(formData.get("password") ?? "");
  if (!invitation) redirect("/set-password?error=This%20setup%20session%20has%20expired.%20Ask%20an%20administrator%20for%20a%20new%20link.");
  if (password !== String(formData.get("confirmPassword") ?? "")) redirect("/set-password?error=Passwords%20do%20not%20match");
  try { await completeInvitation(invitation.email, invitation.tokenHash, password); }
  catch (error) { redirect(`/set-password?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to set password.")}`); }
  (await cookies()).delete("ww_password_setup");
  redirect(`/login?success=password&email=${encodeURIComponent(invitation.email)}`);
}

export async function logout() {
  (await cookies()).delete(cookieName);
  redirect("/login");
}

export async function requireSetup() {
  if (await isConfigured()) redirect("/login");
}
