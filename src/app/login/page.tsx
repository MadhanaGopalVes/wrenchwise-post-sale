import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { login } from "@/app/auth/actions";
import { companyEmailPattern, isConfigured, readSession } from "@/lib/auth";

type LoginPageProps = { searchParams: Promise<{ email?: string; error?: string; success?: string }> };

export default async function LoginPage({ searchParams }: LoginPageProps) {
  if (await readSession((await cookies()).get("ww_session")?.value)) redirect("/dashboard");
  const configured = await isConfigured();
  const { email = "", error, success } = await searchParams;
  return (
    <main className="authShell loginShell">
      <section className="loginFrame" aria-label="WrenchWise sign in">
        <aside className="loginBrandPanel">
          <img className="loginLogo" src="/wrenchwise-logo.png" alt="WrenchWise" width="1990" height="640" />
          <div>
            <p className="eyebrow">Post-sale operations</p>
            <h1>Keep every learner moving forward.</h1>
            <p className="lede">One shared workspace for sales handover, onboarding, learner access, and operations communication.</p>
          </div>
          <p className="loginBrandFoot">Use your approved WrenchWise company account to continue.</p>
        </aside>
        <section className="loginFormPanel">
          <div className="loginFormHeading">
            <p className="eyebrow">Secure sign in</p>
            <h2>Welcome back</h2>
            <p className="muted">Enter your company email and password.</p>
          </div>
          {!configured && <p className="notice">First time here? Complete the one-time admin setup.</p>}
          {error && <p className="error">Unable to sign in with those details.</p>}
          {success === "setup" && <p className="notice">Setup complete. Sign in with your new password.</p>}
          {success === "password" && <p className="notice">Password created securely. Sign in to open your WrenchWise workspace.</p>}
          <form action={login}>
            <label>Company email<input name="email" type="email" autoComplete="email" defaultValue={email} placeholder="you@wrench-wise.com" pattern={companyEmailPattern} title="Use your @wrench-wise.com company email" required /></label>
            <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
            <button type="submit" disabled={!configured}>Sign in</button>
          </form>
          {!configured && <a className="button" href="/setup">Open first-time setup</a>}
        </section>
      </section>
    </main>
  );
}
