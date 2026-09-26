import { setup, requireSetup } from "@/app/auth/actions";

type SetupPageProps = { searchParams: Promise<{ error?: string }> };

export default async function SetupPage({ searchParams }: SetupPageProps) {
  await requireSetup();
  const { error } = await searchParams;
  return (
    <main className="centered"><section className="auth card">
      <p className="eyebrow">WrenchWise Operations</p><h1>One-time setup</h1>
      <p className="muted">Create the local Operations administrator. The password is stored only as a hash.</p>
      {error && <p className="error">Setup is already complete or the values were invalid.</p>}
      <form action={setup}>
        <label>Email<input name="email" type="email" defaultValue="operations@wrench-wise.com" required /></label>
        <label>Password<input name="password" type="password" minLength={8} autoComplete="new-password" required /></label>
        <button type="submit">Create admin account</button>
      </form>
    </section></main>
  );
}
