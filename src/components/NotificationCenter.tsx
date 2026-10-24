"use client";

import { useEffect, useState } from "react";
import type { InAppNotification } from "@/lib/in-app-notifications";

const dismissedKey = "ww-dismissed-alerts";

export function NotificationCenter({ notifications }: { notifications: InAppNotification[] }) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<InAppNotification | null>(null);
  const visible = notifications.filter((notification) => !dismissed.includes(notification.id));

  useEffect(() => {
    try { setDismissed(JSON.parse(sessionStorage.getItem(dismissedKey) ?? "[]")); } catch { setDismissed([]); }
  }, []);
  useEffect(() => { if (visible[0]) setToast(visible[0]); }, [visible[0]?.id]);

  const dismiss = (id: string) => {
    const next = [...dismissed, id];
    setDismissed(next);
    sessionStorage.setItem(dismissedKey, JSON.stringify(next));
    if (toast?.id === id) setToast(null);
  };

  return <div className="notificationCenter">
    {toast && <aside className="notificationToast" role="status"><div><span className="eyebrow">Action needed</span><strong>{toast.title}</strong><p>{toast.detail}</p><a href={toast.href}>Open learner record</a></div><button type="button" aria-label="Dismiss notification" onClick={() => dismiss(toast.id)}>×</button></aside>}
    <button type="button" className="notificationBell" aria-label={`Notifications${visible.length ? `, ${visible.length} unread` : ""}`} aria-expanded={open} onClick={() => setOpen((value) => !value)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>{visible.length > 0 && <span>{visible.length > 9 ? "9+" : visible.length}</span>}</button>
    {open && <section className="notificationPanel" aria-label="Your notifications"><header><div><span className="eyebrow">Your alerts</span><h2>Action centre</h2></div><button type="button" onClick={() => setOpen(false)}>Close</button></header>{visible.length ? <div>{visible.map((notification) => <article key={notification.id}><a href={notification.href} onClick={() => dismiss(notification.id)}><strong>{notification.title}</strong><p>{notification.detail}</p><small>{notification.reference}</small></a><button type="button" aria-label="Dismiss" onClick={() => dismiss(notification.id)}>×</button></article>)}</div> : <p className="muted">You are all caught up.</p>}</section>}
  </div>;
}
