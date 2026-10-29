import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { login } from "@/app/auth/actions";
import { isConfigured, readSession } from "@/lib/auth";

type LoginPageProps = { searchParams: Promise<{ email?: string; error?: string; success?: string }> };

export default async function LoginPage({ searchParams }: LoginPageProps) {
  if (await readSession((await cookies()).get("ww_session")?.value)) redirect("/dashboard");
  const configured = await isConfigured();
  const { email = "", error, success } = await searchParams;
  return (
    <main className="authShell accountAccessShell">
      <section className="accountFrame" aria-label="WrenchWise sign in">
        <aside className="accountContext">
          <img className="accountLogo" src="/wrenchwise-logo.png" alt="WrenchWise" width="1990" height="640" />
          <div>
            <p className="accountKicker">Post-sale operations</p>
            <h1>One workspace for every learner handover.</h1>
            <p>Sales handover, learner onboarding, learning access, collections, and Operations communication stay connected in one accountable record.</p>
          </div>
          <dl className="accountContextFacts">
            <div><dt>Access</dt><dd>Approved company accounts only</dd></div>
            <div><dt>Workspace</dt><dd>Role-aware learner operations</dd></div>
          </dl>
        </aside>
        <section className="accountFormPanel">
          <div className="accountFormHeading">
            <p className="accountKicker">Account access</p>
            <h2>Sign in to your workspace</h2>
            <p>Use the WrenchWise email address and password assigned to you.</p>
          </div>
          {!configured && <p className="accountNotice">This workspace needs its first administrator account before anyone can sign in.</p>}
          {error && <p className="accountError" role="alert">We could not sign you in. Check your company email and password, then try again.</p>}
          {success === "setup" && <p className="accountNotice" role="status">Administrator setup is complete. Sign in with the password you created.</p>}
          {success === "password" && <p className="accountNotice" role="status">Your password is ready. Sign in to open your workspace.</p>}
          <form action={login} className="accountForm">
            <label htmlFor="login-email">Company email<input id="login-email" name="email" type="email" autoComplete="email" defaultValue={email} placeholder="you@wrench-wise.com" title="Use your @wrench-wise.com company email" required /></label>
            <label htmlFor="login-password">Password<input id="login-password" name="password" type="password" autoComplete="current-password" required /></label>
            <button type="submit" disabled={!configured}>Sign in</button>
          </form>
          {!configured && <a className="button secondary accountSetupLink" href="/setup">Set up administrator access</a>}
        </section>
      </section>
    </main>
  );
}
