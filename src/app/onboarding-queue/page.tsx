import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { listUsers, readSession } from "@/lib/auth";
import { isActiveOnboardingHandover, listOnboardingQueue } from "@/lib/onboarding-queue";
import { canAccessOperations } from "@/lib/roles";
import { OnboardingQueueWorkspace } from "./OnboardingQueueWorkspace";

export default async function Page({ searchParams }: { searchParams: Promise<{ submitted?: string; updated?: string; open?: string; error?: string }> }) { const user = await readSession((await cookies()).get("ww_session")?.value); if (!user || !canAccessOperations(user.role)) redirect("/dashboard"); const [records, users, query] = await Promise.all([listOnboardingQueue(), listUsers(), searchParams]); const active = records.filter(isActiveOnboardingHandover); const visible = user.role === "ops_associate" ? active.filter((record) => record.assignedOpsEmail?.toLowerCase() === user.email.toLowerCase()) : active; return <main className="shell queueWorkspace"><OnboardingQueueWorkspace records={visible} names={Object.fromEntries(users.map((item) => [item.email, item.fullName]))} submitted={query.submitted} updated={query.updated} open={query.open} error={query.error} /></main>; }
