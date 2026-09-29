import Link from "next/link";

export default function Home() {
  return (
    <main className="centered"><section className="hero card">
      <p className="eyebrow">WrenchWise Operations</p><h1>Post-Sale</h1>
      <p className="lede">One reliable place for student onboarding, TrainerCentral access, communication, and collections.</p>
      <Link className="button" href="/login">Sign in</Link>
    </section></main>
  );
}
