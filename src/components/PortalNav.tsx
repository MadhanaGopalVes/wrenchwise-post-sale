"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { canAccessAnalytics, canAccessCollections, canAccessOperations, canManageOperationsTeam, canSubmitSales, labelForRole, type Role } from "@/lib/roles";

export function PortalIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    dashboard: "M3 10 12 3l9 7M5 9v12h5v-7h4v7h5V9",
    sales: "M14 2H5v20h14V7l-5-5v5h5M8 12h8M8 16h5",
    tickets: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
    inbox: "M4 4h16v16H4zM4 6l8 6 8-6M8 14h8",
    alerts: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4",
    search: "m21 21-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
    batches: "M4 5h16v16H4zM8 2v6M16 2v6M4 10h16M8 14h2M14 14h2M8 18h2",
    learning: "m2 8 10-5 10 5-10 5-10-5M6 10v7c4 3 8 3 12 0v-7M22 8v8",
    team: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M17 3a4 4 0 0 1 0 8M22 21v-2a4 4 0 0 0-3-3.87",
    import: "M12 3v12m0-12-4 4m4-4 4 4M5 17v3h14v-3",
    analytics: "M4 19V9m5 10V5m5 14v-7m5 7V3M2 21h20",
    journey: "M4 5h5v5H4zM15 5h5v5h-5zM4 15h5v5H4zM15 15h5v5h-5zM9 7.5h6M12 10v4M9 17.5h6",
  };
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] ?? paths.tickets} /></svg>;
}

export function PortalNav({ user, connected }: { user: { fullName: string; email: string; role: Role }; connected: boolean }) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  if (["/login", "/setup", "/set-password"].includes(pathname)) return null;
  const workspaceName = user.role === "admin" ? "Organisation control" : user.role === "ops_manager" || user.role === "operations" ? "Operations control" : user.role === "ops_associate" ? "My Operations work" : user.role === "sales_manager" || user.role === "management" ? "Sales recovery" : "Sales work";
  const links = [
    { href: "/dashboard", title: workspaceName, icon: "dashboard", show: true, group: "Daily work" },
    { href: "/sales", title: "New enrolment", icon: "sales", show: canSubmitSales(user.role), group: "Daily work" },
    { href: "/onboarding-queue", title: "Onboarding queue", icon: "tickets", show: canAccessOperations(user.role), group: "Daily work" },
    { href: "/tickets", title: "Learner queue", icon: "tickets", show: true, group: "Daily work" },
    { href: "/tickets/inbox", title: "Learner inbox", icon: "inbox", show: canAccessOperations(user.role), group: "Daily work" },
    { href: "/mail-centre", title: "Mail Centre", icon: "inbox", show: canAccessOperations(user.role), group: "Daily work" },
    { href: "/operations/alerts", title: "Attention centre", icon: "alerts", show: canAccessOperations(user.role), group: "Daily work" },
    { href: "/collections", title: "Collections worklist", icon: "analytics", show: canAccessCollections(user.role), group: "Insights" },
    { href: "/search", title: "Learner search", icon: "search", show: true, group: "Insights" },
    { href: "/analytics", title: "Performance", icon: "analytics", show: canAccessAnalytics(user.role), group: "Insights" },
    { href: "/journey", title: "Journey playground", icon: "journey", show: user.role === "admin", group: "Insights" },
    { href: "/admin/batches", title: "Delivery calendar", icon: "batches", show: canAccessOperations(user.role), group: "Delivery" },
    { href: "/trainercentral", title: "Learning access", icon: "learning", show: canAccessOperations(user.role), group: "Delivery" },
    { href: "/admin/users", title: "Team & roles", icon: "team", show: canManageOperationsTeam(user.role), group: "Control room" },
    { href: "/admin/data-import", title: "Historic records", icon: "import", show: ["admin", "ops_manager"].includes(user.role), group: "Control room" },
    { href: "/admin/integrations", title: "Connections", icon: "dashboard", show: user.role === "admin", group: "Control room" },
  ].filter((link) => link.show && (connected || link.href === "/dashboard"));
  const groups = ["Daily work", "Insights", "Delivery", "Control room"] as const;
  return <aside className="portalNav"><div className="portalNavHeader"><Link href="/dashboard" className="portalBrand"><img src="/wrenchwise-logo.png" alt="WrenchWise" width="1990" height="640" /></Link><button type="button" className="mobileNavToggle secondary" aria-expanded={mobileMenuOpen} aria-controls="workspace-navigation" onClick={() => setMobileMenuOpen((open) => !open)}>{mobileMenuOpen ? "Close" : "Menu"}</button></div><div className="workspaceLabel"><span>Workspace</span><strong>{workspaceName}</strong></div><nav id="workspace-navigation" className={mobileMenuOpen ? "mobileNavOpen" : undefined} aria-label="Workspace navigation">{groups.map((group) => { const groupedLinks = links.filter((link) => link.group === group); return groupedLinks.length ? <div className="navGroup" key={group}><span className="navGroupLabel">{group}</span>{groupedLinks.map((link) => <Link key={link.href} href={link.href} onClick={() => setMobileMenuOpen(false)} aria-current={pathname === link.href || (link.href === "/tickets" && pathname.startsWith("/tickets/")) ? "page" : undefined}><PortalIcon name={link.icon} />{link.title}</Link>)}</div> : null; })}</nav><div className="navIdentity"><span className="avatar">{(user.fullName || user.email).slice(0, 1).toUpperCase()}</span><div><strong>{user.fullName || user.email}</strong><small>{labelForRole(user.role)}</small></div></div></aside>;
}
