"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function ReplySync({ ticketId }: { ticketId: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "syncing" | "done" | "failed">("idle");
  const sync = async () => {
    if (state === "syncing") return;
    setState("syncing");
    try {
      const response = await fetch(`/api/tickets/${encodeURIComponent(ticketId)}/sync-replies`, { method: "POST" });
      const result = await response.json() as { added?: number; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Reply sync failed.");
      setState("done");
      if (result.added) router.refresh();
    } catch { setState("failed"); }
  };
  useEffect(() => { void sync(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="replySync"><button className="secondary" type="button" onClick={() => void sync()} disabled={state === "syncing"}>{state === "syncing" ? "Checking replies…" : "Refresh replies"}</button>{state === "failed" && <span className="error">Reply sync failed. Check the agent&apos;s Zoho connection.</span>}</div>;
}
