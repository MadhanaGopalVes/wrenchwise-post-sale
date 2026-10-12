import { randomBytes } from "node:crypto";

import { database } from "./database.ts";

const accountsBase = (process.env.ZOHO_ACCOUNTS_BASE ?? "https://accounts.zoho.in").replace(/\/$/, "");
const mailBase = (process.env.ZOHO_MAIL_BASE ?? "https://mail.zoho.in").replace(/\/$/, "");
const redirectUri = process.env.ZOHO_REDIRECT_URI ?? "https://wrenchwise-post-sale.vercel.app/api/zoho/callback";
const configuredSender = (process.env.ZOHO_SENDER ?? "operations@wrench-wise.com").toLowerCase();

type Connection = { refresh_token: string; account_id: string };
type ZohoAttachment = { storeName: string; attachmentName: string; attachmentPath: string };

function configured() {
  return Boolean(process.env.ZOHO_CLIENT_ID && process.env.ZOHO_CLIENT_SECRET && database());
}

async function connection(): Promise<Connection | null> {
  const sql = database();
  if (!sql) return null;
  const [row] = await sql`SELECT refresh_token, account_id FROM zoho_connection WHERE id = true`;
  return row ? { refresh_token: String(row.refresh_token), account_id: String(row.account_id) } : null;
}

async function accessToken() {
  const saved = await connection();
  if (!saved || !process.env.ZOHO_CLIENT_ID || !process.env.ZOHO_CLIENT_SECRET) throw new Error("Zoho Mail is not connected yet.");
  const body = new URLSearchParams({ refresh_token: saved.refresh_token, grant_type: "refresh_token", client_id: process.env.ZOHO_CLIENT_ID, client_secret: process.env.ZOHO_CLIENT_SECRET });
  const response = await fetch(`${accountsBase}/oauth/v2/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, cache: "no-store" });
  const payload = await response.json() as { access_token?: string; error?: string };
  if (!response.ok || !payload.access_token) throw new Error(payload.error ?? "Zoho Mail token refresh failed.");
  const accounts = await fetch(`${mailBase}/api/accounts`, { headers: { Accept: "application/json", Authorization: `Zoho-oauthtoken ${payload.access_token}` }, cache: "no-store" });
  const accountPayload = await accounts.json() as { data?: Array<{ accountId?: string | number; mailboxAddress?: string; primaryEmailAddress?: string; emailAddress?: Array<{ mailId?: string }>; sendMailDetails?: Array<{ fromAddress?: string; status?: boolean }> }> };
  const account = accountPayload.data?.find((item) => String(item.accountId) === saved.account_id);
  const sendAddresses = account?.sendMailDetails?.filter((item) => item.status !== false).map((item) => item.fromAddress?.toLowerCase()).filter((item): item is string => Boolean(item)) ?? [];
  const fromAddress = sendAddresses.includes(configuredSender) ? configuredSender : undefined;
  if (!fromAddress) throw new Error(`Zoho connected mailbox does not expose ${configuredSender} as a send-enabled address.`);
  return { token: payload.access_token, accountId: saved.account_id, fromAddress };
}

async function zohoFetch(path: string, init: RequestInit = {}) {
  const request = async (token: string) => fetch(`${mailBase}${path}`, { ...init, headers: { Accept: "application/json", Authorization: `Zoho-oauthtoken ${token}`, ...init.headers }, cache: "no-store" });
  let { token } = await accessToken();
  let response = await request(token);
  if (response.status === 401) {
    // Access tokens are short-lived; refresh once before surfacing an outage.
    ({ token } = await accessToken());
    response = await request(token);
  }
  const payload = await response.json().catch(() => ({})) as { status?: { code?: number; description?: string }; data?: { moreInfo?: string } };
  if (!response.ok || (payload.status?.code && payload.status.code >= 300)) throw new Error([payload.status?.description, payload.data?.moreInfo].filter(Boolean).join(": ") || "Zoho Mail request failed.");
  return payload;
}

export async function checkZohoConnection() {
  await accessToken();
  return true;
}

export function zohoConnectionReady() { return configured(); }
export function zohoStartUrl(state: string) {
  if (!configured()) throw new Error("Add ZOHO_CLIENT_ID and ZOHO_CLIENT_SECRET to Vercel first.");
  const url = new URL(`${accountsBase}/oauth/v2/auth`);
  url.search = new URLSearchParams({ response_type: "code", client_id: process.env.ZOHO_CLIENT_ID!, redirect_uri: redirectUri, access_type: "offline", prompt: "consent", scope: "ZohoMail.accounts.READ,ZohoMail.messages.ALL", state }).toString();
  return url;
}

export function createZohoState() { return randomBytes(24).toString("hex"); }

export async function finishZohoConnection(code: string, userEmail?: string) {
  if (!configured()) throw new Error("Zoho Mail is not configured on this deployment.");
  const body = new URLSearchParams({ grant_type: "authorization_code", code, client_id: process.env.ZOHO_CLIENT_ID!, client_secret: process.env.ZOHO_CLIENT_SECRET!, redirect_uri: redirectUri });
  const response = await fetch(`${accountsBase}/oauth/v2/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, cache: "no-store" });
  const token = await response.json() as { access_token?: string; refresh_token?: string; error?: string };
  if (!response.ok || !token.access_token || !token.refresh_token) throw new Error(token.error ?? "Zoho authorization did not return a refresh token.");
  const accounts = await fetch(`${mailBase}/api/accounts`, { headers: { Accept: "application/json", Authorization: `Zoho-oauthtoken ${token.access_token}` }, cache: "no-store" });
  const accountPayload = await accounts.json() as { data?: Array<{ accountId?: string | number; mailboxAddress?: string; primaryEmailAddress?: string; emailAddress?: Array<{ mailId?: string }>; sendMailDetails?: Array<{ fromAddress?: string; status?: boolean }>; primaryAccount?: boolean }> };
  const account = accountPayload.data?.find((item) => configuredSender && item.sendMailDetails?.some((send) => send.fromAddress?.toLowerCase() === configuredSender)) ?? accountPayload.data?.find((item) => item.primaryAccount) ?? accountPayload.data?.[0];
  if (!accounts.ok || !account?.accountId) throw new Error("Zoho did not return a send-capable mail account.");
  // Only the Operations mailbox owns the shared sender token. Other users authorize their own Zoho account for the mandatory access gate without replacing it.
  if (!userEmail || userEmail.toLowerCase() === configuredSender) {
    const sql = database();
    await sql!`INSERT INTO zoho_connection (id, refresh_token, account_id, connected_at) VALUES (true, ${token.refresh_token}, ${String(account.accountId)}, now()) ON CONFLICT (id) DO UPDATE SET refresh_token = EXCLUDED.refresh_token, account_id = EXCLUDED.account_id, connected_at = now()`;
  }
}

async function uploadAttachments(accountId: string, files: File[]) {
  if (!files.length) return [] as ZohoAttachment[];
  const form = new FormData();
  for (const file of files) form.append("attach", file, file.name);
  const response = await zohoFetch(`/api/accounts/${accountId}/messages/attachments?uploadType=multipart&isInline=false`, { method: "POST", body: form });
  return Array.isArray(response.data) ? response.data as ZohoAttachment[] : [];
}

export async function sendZohoEmail(input: { toAddress: string; subject: string; bodyHtml: string; files: File[] }) {
  if (input.files.length > 5 || input.files.some((file) => file.size > 10 * 1024 * 1024)) throw new Error("Use up to 5 attachments, each 10 MB or smaller.");
  const { accountId, fromAddress } = await accessToken();
  const attachments = await uploadAttachments(accountId, input.files);
  const message = { fromAddress, toAddress: input.toAddress, subject: input.subject, content: input.bodyHtml, mailFormat: "html", ...(attachments.length ? { attachments } : {}) };
  const response = await zohoFetch(`/api/accounts/${accountId}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(message) });
  const data = response.data as { messageId?: string } | undefined;
  return data?.messageId;
}
