/**
 * Browser-facing API routes use the session cookie. Require a same-origin
 * mutation as a second line of defence against cross-site request forgery.
 * Webhooks and scheduled jobs deliberately do not use this helper: they have
 * their own signed-secret authentication.
 */
export function isTrustedMutationOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return process.env.NODE_ENV !== "production";

  const trusted = new Set<string>();
  try { trusted.add(new URL(request.url).origin); } catch { /* invalid request URL is not trusted */ }
  for (const value of [process.env.APP_URL, process.env.NEXT_PUBLIC_APP_URL]) {
    if (!value) continue;
    try { trusted.add(new URL(value).origin); } catch { /* invalid configuration is ignored */ }
  }
  return trusted.has(origin);
}

export function rejectUntrustedMutation(request: Request) {
  return isTrustedMutationOrigin(request)
    ? undefined
    : Response.json({ error: "Cross-site request rejected." }, { status: 403, headers: { "Cache-Control": "no-store" } });
}
