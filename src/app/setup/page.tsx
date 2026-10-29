import { setup, requireSetup } from "@/app/auth/actions";

type SetupPageProps = { searchParams: Promise<{ error?: string }> };

export default async function SetupPage({ searchParams }: SetupPageProps) {
  await requireSetup();
  const { error } = await searchParams;
  return (
    <main className="authShell accountAccessShell">
      <section className="accountFrame accountFrameCompact" aria-label="WrenchWise administrator setup">
        <aside className="accountContext">
          <img className="accountLogo" src="/wrenchwise-logo.png" alt="WrenchWise" width="1990" height="640" />
          <div><p className="accountKicker">First-time setup</p><h1>Establish the Operations control room.</h1><p>Create the first administrator account. This step is available only before the workspace has been configured.</p></div>
        </aside>
        <section className="accountFormPanel">
          <div className="accountFormHeading"><p className="accountKicker">Administrator account</p><h2>Create the first sign-in</h2><p>Your password is stored as a secure hash and is never displayed in the portal.</p></div>
          {error && <p className="accountError" role="alert">Setup is already complete or the supplied details are not valid.</p>}
          <form action={setup} className="accountForm">
            <label htmlFor="setup-email">Company email<input id="setup-email" name="email" type="email" defaultValue="operations@wrench-wise.com" autoComplete="email" required /></label>
            <label htmlFor="setup-password">Password<input id="setup-password" name="password" type="password" minLength={8} autoComplete="new-password" aria-describedby="setup-password-rule" required /></label>
            <small id="setup-password-rule">Use at least 8 characters.</small>
            <button type="submit">Create administrator account</button>
          </form>
          <a className="accountBackLink" href="/login">Back to sign in</a>
        </section>
      </section>
    </main>
  );
}
