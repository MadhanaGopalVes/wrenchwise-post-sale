import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import AnalyticsWorkspace from "./AnalyticsWorkspace";
import { readSession } from "@/lib/auth";
import { getAnalyticsData } from "@/lib/analytics";
import { canAccessAnalytics } from "@/lib/roles";
import { hasZohoConnection } from "@/lib/zoho";

export default async function AnalyticsPage() {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (!canAccessAnalytics(user.role)) redirect("/dashboard");
  if (user.role !== "admin" && !(await hasZohoConnection(user.email))) redirect("/dashboard?zohoRequired=1");
  const data = await getAnalyticsData();
  return <main className="shell"><header className="topbar analyticsTopbar"><div><p className="analyticsKicker">Operations reporting</p><h1>Performance</h1><p className="muted">A decision report for learner delivery, collections, access, and learning health. One report scope drives every figure and record below.</p></div></header><AnalyticsWorkspace data={data} /></main>;
}
