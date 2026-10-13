import { setPassword } from "@/app/auth/actions";

type Props = { searchParams: Promise<{ email?: string; token?: string; error?: string }> };

export default async function SetPasswordPage({ searchParams }: Props) {
  const { email = "", token = "", error } = await searchParams;
  return <main className="authShell"><section className="authCard"><p className="eyebrow">WrenchWise Operations</p><h1>Set your password</h1><p className="muted">Create your own password to access the Post-Sale portal.</p>{error && <p className="error">{error}</p>}<form action={setPassword}><input type="hidden" name="email" value={email} /><input type="hidden" name="token" value={token} /><label>Email<input value={email} readOnly /></label><label>Password<input name="password" type="password" minLength={8} autoComplete="new-password" required /></label><label>Confirm password<input name="confirmPassword" type="password" minLength={8} autoComplete="new-password" required /></label><button type="submit">Set password</button></form></section></main>;
}
