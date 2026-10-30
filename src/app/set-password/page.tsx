import { setPassword } from "@/app/auth/actions";
import { readPasswordSetupSession } from "@/lib/auth";
import { cookies } from "next/headers";

type Props = { searchParams: Promise<{ error?: string }> };

export default async function SetPasswordPage({ searchParams }: Props) {
  const { error } = await searchParams;
  const invitation = await readPasswordSetupSession((await cookies()).get("ww_password_setup")?.value);
  return (
    <main className="authShell accountAccessShell">
      <section className="accountFrame accountFrameCompact" aria-label="Set WrenchWise password">
        <aside className="accountContext">
          <img className="accountLogo" src="/wrenchwise-logo.png" alt="WrenchWise" width="1990" height="640" />
          <div><p className="accountKicker">Invited team member</p><h1>Finish your workspace access.</h1><p>Set a personal password for this approved account, then use it to sign in to your role-specific learner workspace.</p></div>
        </aside>
        <section className="accountFormPanel">
          <div className="accountFormHeading"><p className="accountKicker">Password setup</p><h2>Create your password</h2><p>This invitation is linked to the company email shown below.</p></div>
          {error && <p className="accountError" role="alert">{error}</p>}
          {invitation ? <form action={setPassword} className="accountForm">
            <label htmlFor="invite-email">Company email<input id="invite-email" value={invitation.email} readOnly /></label>
            <label htmlFor="invite-password">Password<input id="invite-password" name="password" type="password" minLength={8} autoComplete="new-password" aria-describedby="invite-password-rule" required /></label>
            <label htmlFor="invite-confirm-password">Confirm password<input id="invite-confirm-password" name="confirmPassword" type="password" minLength={8} autoComplete="new-password" required /></label>
            <small id="invite-password-rule">Use at least 8 characters and keep this password private.</small>
            <button type="submit">Save password and continue</button>
          </form> : <p className="accountError" role="alert">Open the newest password-setup link from your WrenchWise email, or ask an administrator to send a fresh link.</p>}
          <a className="accountBackLink" href="/login">Back to sign in</a>
        </section>
      </section>
    </main>
  );
}
