import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { login } from "@/app/auth/actions";
import { isConfigured, readSession } from "@/lib/auth";

type LoginPageProps = { searchParams: Promise<{ error?: string; success?: string }> };

export default async function LoginPage({ searchParams }: LoginPageProps) {
  if (await readSession((await cookies()).get("ww_session")?.value)) redirect("/dashboard");
  const configured = await isConfigured();
  const { error, success } = await searchParams;
  return (
    <main className="centered"><section className="auth card">
      <img className="authLogo" src="/wrenchwise-logo.png" alt="WrenchWise" width="1990" height="640" /><h1>Welcome back</h1>
      <p className="muted">Use your approved company account.</p>
      {!configured && <p className="notice">First time here? Complete the one-time admin setup.</p>}
      {error && <p className="error">Unable to sign in with those details.</p>}
      {success === "setup" && <p className="notice">Setup complete. Sign in with your new password.</p>}
      <form action={login}>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        <button type="submit" disabled={!configured}>Sign in</button>
      </form>
      {!configured && <a className="button" href="/setup">Open first-time setup</a>}
    </section></main>
  );
}
