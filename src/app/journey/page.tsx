import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { JourneyPlayground } from "./JourneyPlayground";
import { readSession } from "@/lib/auth";
import { canAccessOperations } from "@/lib/roles";

/** A training-only route: it deliberately reads no learner tickets or payment data. */
export default async function JourneyPage() {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (!canAccessOperations(user.role)) redirect("/dashboard");
  return <JourneyPlayground roleLabel="Guided Operations training" />;
}
