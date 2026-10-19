import type { Metadata } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { readSession } from "@/lib/auth";
import { hasZohoConnection } from "@/lib/zoho";
import { PortalNav } from "@/components/PortalNav";

import "./globals.css";

export const metadata: Metadata = {
  title: "WrenchWise Post-Sale",
  description: "Student onboarding, access, communication, and collections.",
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const connected = user ? user.role === "admin" || await hasZohoConnection(user.email) : false;
  return (
    <html lang="en" data-theme="wrenchwise">
      <body>{user && <PortalNav user={{ fullName: user.fullName, email: user.email, role: user.role }} connected={connected} />}{children}</body>
    </html>
  );
}
