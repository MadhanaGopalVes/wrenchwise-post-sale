import type { Metadata } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { readSession } from "@/lib/auth";
import { hasZohoConnection } from "@/lib/zoho";
import { PortalNav } from "@/components/PortalNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { NotificationCenter } from "@/components/NotificationCenter";
import { getInAppNotifications } from "@/lib/in-app-notifications";
import { canSubmitSales, labelForRole } from "@/lib/roles";

import "./globals.css";

export const metadata: Metadata = {
  title: "WrenchWise Post-Sale",
  description: "Student onboarding, access, communication, and collections.",
  icons: { icon: "/icon.svg" },
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const connected = user ? user.role === "admin" || await hasZohoConnection(user.email) : false;
  const notifications = user ? await getInAppNotifications(user) : [];
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <body><script dangerouslySetInnerHTML={{ __html: "try{document.documentElement.dataset.theme=localStorage.getItem('ww-theme')==='light'?'light':'dark'}catch(e){}" }} />{user && <PortalNav user={{ fullName: user.fullName, email: user.email, role: user.role }} connected={connected} />}{user && <header className="portalTopbar"><div className="portalTopbarContext"><span>{labelForRole(user.role)}</span><strong>Post-sale workspace</strong></div><div className="portalTopbarActions"><a className="portalSearchLink" href="/search">Search learners</a>{canSubmitSales(user.role) && <a className="portalCreateLink" href="/sales">New enrolment</a>}<ThemeToggle /><NotificationCenter notifications={notifications} /></div></header>}{children}</body>
    </html>
  );
}
