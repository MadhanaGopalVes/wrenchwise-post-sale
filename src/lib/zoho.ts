import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

import { database } from "./database.ts";

const accountsBase = (process.env.ZOHO_ACCOUNTS_BASE ?? "https://accounts.zoho.in").replace(/\/$/, "");
const mailBase = (process.env.ZOHO_MAIL_BASE ?? "https://mail.zoho.in").replace(/\/$/, "");
const configuredSender = (process.env.ZOHO_SENDER ?? "operations@wrench-wise.com").toLowerCase();
const localConnectionPath = `${process.cwd()}/.data/zoho.json`;
const localUserConnectionsPath = `${process.cwd()}/.data/zoho-users.json`;

type Connection = { refresh_token: string; account_id: string; sender_address: string; connected_at?: string; last_verified_at?: string };
type ZohoAttachment = { storeName: string; attachmentName: string; attachmentPath: string; url?: string };
type Access = { token: string; accountId: string; fromAddress: string; expiresAt: number };
type ZohoPayload = { status?: { code?: number; description?: string }; data?: unknown };
export type ZohoInboxMessage = { messageId: string; threadId?: string; folderId: string; fromAddress: string; toAddress: string; subject: string; bodyHtml: string; receivedAt: string; hasAttachment: boolean };

const cachedAccess = new Map<string, Access>();
let schemaReady: Promise<void> | undefined;

function configured() {
  return Boolean(process.env.ZOHO_CLIENT_ID && process.env.ZOHO_CLIENT_SECRET && (database() || process.env.NODE_ENV !== "production"));
}

async function ensureSchema() {
  const sql = database();
  if (!sql) return;
  schemaReady ??= sql`CREATE TABLE IF NOT EXISTS user_zoho_connections (
    email TEXT PRIMARY KEY REFERENCES users(email), refresh_token TEXT NOT NULL, account_id TEXT NOT NULL,
    sender_address TEXT NOT NULL, connected_at TIMESTAMPTZ NOT NULL DEFAULT now(), last_verified_at TIMESTAMPTZ
  )`.then(() => undefined);
  await schemaReady;
}

async function localUserConnections() {
  try { return JSON.parse(await readFile(localUserConnectionsPath, "utf8")) as Record<string, Connection>; }
  catch { return {}; }
}

async function connection(email?: string): Promise<Connection | null> {
  const key = email?.toLowerCase();
  const sql = database();
  if (sql) {
    if (key) {
      await ensureSchema();
      const [row] = await sql`SELECT refresh_token, account_id, sender_address, connected_at, last_verified_at FROM user_zoho_connections WHERE email = ${key}`;
      if (row) return { refresh_token: String(row.refresh_token), account_id: String(row.account_id), sender_address: String(row.sender_address), connected_at: String(row.connected_at), last_verified_at: row.last_verified_at ? String(row.last_verified_at) : undefined };
      return key === configuredSender ? connection() : null;
    }
    const [row] = await sql`SELECT refresh_token, account_id, connected_at FROM zoho_connection WHERE id = true`;
    return row ? { refresh_token: String(row.refresh_token), account_id: String(row.account_id), sender_address: configuredSender, connected_at: String(row.connected_at) } : null;
  }
  if (process.env.NODE_ENV === "production") return null;
  try {
    if (key) return (await localUserConnections())[key] ?? (key === configuredSender ? connection() : null);
    const saved = JSON.parse(await readFile(localConnectionPath, "utf8")) as Omit<Connection, "sender_address"> & { sender_address?: string };
    return { ...saved, sender_address: saved.sender_address ?? configuredSender };
  } catch { return null; }
}

async function saveConnection(saved: Connection, email?: string) {
  const key = email?.toLowerCase();
  const sql = database();
  if (sql) {
    if (key) {
      await ensureSchema();
      await sql`INSERT INTO user_zoho_connections (email, refresh_token, account_id, sender_address, connected_at, last_verified_at)
        VALUES (${key}, ${saved.refresh_token}, ${saved.account_id}, ${saved.sender_address}, now(), now())
        ON CONFLICT (email) DO UPDATE SET refresh_token = EXCLUDED.refresh_token, account_id = EXCLUDED.account_id, sender_address = EXCLUDED.sender_address, connected_at = now(), last_verified_at = now()`;
    } else {
      await sql`INSERT INTO zoho_connection (id, refresh_token, account_id, connected_at) VALUES (true, ${saved.refresh_token}, ${saved.account_id}, now()) ON CONFLICT (id) DO UPDATE SET refresh_token = EXCLUDED.refresh_token, account_id = EXCLUDED.account_id, connected_at = now()`;
    }
    return;
  }
  if (process.env.NODE_ENV === "production") throw new Error("Zoho Mail connection requires the production database.");
  await mkdir(`${process.cwd()}/.data`, { recursive: true });
  if (key) {
    const connections = await localUserConnections();
    connections[key] = saved;
    await writeFile(localUserConnectionsPath, JSON.stringify(connections, null, 2), { encoding: "utf8", mode: 0o600 });
  } else await writeFile(localConnectionPath, JSON.stringify(saved, null, 2), { encoding: "utf8", mode: 0o600 });
}

async function accessToken(email?: string) {
  const key = email?.toLowerCase() ?? configuredSender;
  const cached = cachedAccess.get(key);
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached;
  const saved = await connection(email);
  if (!saved || !process.env.ZOHO_CLIENT_ID || !process.env.ZOHO_CLIENT_SECRET) throw new Error(email ? `Zoho Mail is not connected for ${email}.` : "The Operations Zoho mailbox is not connected yet.");
  const body = new URLSearchParams({ refresh_token: saved.refresh_token, grant_type: "refresh_token", client_id: process.env.ZOHO_CLIENT_ID, client_secret: process.env.ZOHO_CLIENT_SECRET });
  const response = await fetch(`${accountsBase}/oauth/v2/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, cache: "no-store" });
  const payload = await response.json() as { access_token?: string; expires_in?: number; error?: string };
  if (!response.ok || !payload.access_token) throw new Error(payload.error ?? "Zoho Mail token refresh failed.");
  const accounts = await fetch(`${mailBase}/api/accounts`, { headers: { Accept: "application/json", Authorization: `Zoho-oauthtoken ${payload.access_token}` }, cache: "no-store" });
  const accountPayload = await accounts.json() as { data?: Array<{ accountId?: string | number; sendMailDetails?: Array<{ fromAddress?: string; status?: boolean }> }> };
  const account = accountPayload.data?.find((item) => String(item.accountId) === saved.account_id);
  const sendAddresses = account?.sendMailDetails?.filter((item) => item.status !== false).map((item) => item.fromAddress?.toLowerCase()).filter((item): item is string => Boolean(item)) ?? [];
  const expectedSender = saved.sender_address.toLowerCase();
  if (!sendAddresses.includes(expectedSender)) throw new Error(`Zoho connected mailbox does not expose ${expectedSender} as a send-enabled address.`);
  const expiresIn = Number(payload.expires_in ?? 3_600);
  const access = { token: payload.access_token, accountId: saved.account_id, fromAddress: expectedSender, expiresAt: Date.now() + (expiresIn > 100_000 ? expiresIn : expiresIn * 1_000) };
  cachedAccess.set(key, access);
  if (email && database()) await database()!`UPDATE user_zoho_connections SET last_verified_at = now() WHERE email = ${key}`;
  return access;
}

async function zohoFetch(path: string, init: RequestInit = {}, email?: string) {
  const request = async (token: string) => fetch(`${mailBase}${path}`, { ...init, headers: { Accept: "application/json", Authorization: `Zoho-oauthtoken ${token}`, ...init.headers }, cache: "no-store" });
  let { token } = await accessToken(email);
  let response = await request(token);
  if (response.status === 401) {
    cachedAccess.delete(email?.toLowerCase() ?? configuredSender);
    ({ token } = await accessToken(email));
    response = await request(token);
  }
  const payload = await response.json().catch(() => ({})) as ZohoPayload;
  if (!response.ok || (payload.status?.code && payload.status.code >= 300)) {
    const details = typeof payload.data === "object" && payload.data ? payload.data as Record<string, unknown> : {};
    const moreInfo = String(details.moreInfo ?? details.errorCode ?? details.description ?? "");
    const status = payload.status?.description || `Zoho Mail request failed (HTTP ${response.status}).`;
    throw new Error([status, moreInfo].filter(Boolean).join(": "));
  }
  return payload;
}

export async function checkZohoConnection(email?: string) { await accessToken(email); return true; }
export async function hasZohoConnection(email: string) { return Boolean(await connection(email)); }
export async function hasSharedZohoConnection() { return Boolean(await connection()); }
export function zohoConnectionReady() { return configured(); }
export function zohoReturnPath(value: string | undefined) {
  return value && new Set(["/dashboard", "/admin/users", "/admin/integrations", "/mail-centre"]).has(value) ? value : "/dashboard";
}
export function zohoStartUrl(state: string, callbackUrl: string) {
  if (!configured()) throw new Error("Add ZOHO_CLIENT_ID and ZOHO_CLIENT_SECRET to .env.local or deployment settings.");
  const url = new URL(`${accountsBase}/oauth/v2/auth`);
  url.search = new URLSearchParams({ response_type: "code", client_id: process.env.ZOHO_CLIENT_ID!, redirect_uri: callbackUrl, access_type: "offline", prompt: "consent", scope: "ZohoMail.accounts.READ,ZohoMail.messages.ALL,ZohoMail.folders.READ", state }).toString();
  return url;
}
export function createZohoState() { return randomBytes(24).toString("hex"); }

export async function finishZohoConnection(code: string, userEmail: string | undefined, callbackUrl: string) {
  if (!configured()) throw new Error("Zoho Mail is not configured on this deployment.");
  if (!userEmail) throw new Error("Your portal session expired. Sign in and connect Zoho Mail again.");
  const expectedSender = userEmail.toLowerCase();
  const body = new URLSearchParams({ grant_type: "authorization_code", code, client_id: process.env.ZOHO_CLIENT_ID!, client_secret: process.env.ZOHO_CLIENT_SECRET!, redirect_uri: callbackUrl });
  const response = await fetch(`${accountsBase}/oauth/v2/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, cache: "no-store" });
  const token = await response.json() as { access_token?: string; refresh_token?: string; error?: string };
  if (!response.ok || !token.access_token || !token.refresh_token) throw new Error(token.error ?? "Zoho authorization did not return a refresh token.");
  const accounts = await fetch(`${mailBase}/api/accounts`, { headers: { Accept: "application/json", Authorization: `Zoho-oauthtoken ${token.access_token}` }, cache: "no-store" });
  const accountPayload = await accounts.json() as { data?: Array<{ accountId?: string | number; sendMailDetails?: Array<{ fromAddress?: string; status?: boolean }> }> };
  const account = accountPayload.data?.find((item) => item.sendMailDetails?.some((send) => send.status !== false && send.fromAddress?.toLowerCase() === expectedSender));
  if (!accounts.ok || !account?.accountId) throw new Error(`Sign in to the Zoho mailbox that can send as ${expectedSender}.`);
  const saved = { refresh_token: token.refresh_token, account_id: String(account.accountId), sender_address: expectedSender, connected_at: new Date().toISOString(), last_verified_at: new Date().toISOString() };
  await saveConnection(saved, expectedSender === configuredSender ? undefined : expectedSender);
  cachedAccess.delete(expectedSender);
}

const safeAttachmentTypes = new Set(["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "image/png", "image/jpeg", "text/plain", "text/csv", "application/zip"]);
function validateAttachments(files: File[]) {
  if (files.length > 5 || files.some((file) => file.size > 10 * 1024 * 1024)) throw new Error("Use up to 5 attachments, each 10 MB or smaller.");
  if (files.some((file) => !safeAttachmentTypes.has(file.type))) throw new Error("Attachments must be PDF, Word, Excel, PNG, JPG, TXT, CSV, or ZIP files.");
}
async function uploadAttachments(accountId: string, files: File[], inline: boolean, email?: string) {
  if (!files.length) return [] as ZohoAttachment[];
  const form = new FormData();
  for (const file of files) form.append("attach", file, file.name);
  const response = await zohoFetch(`/api/accounts/${accountId}/messages/attachments?uploadType=multipart&isInline=${inline}`, { method: "POST", body: form }, email);
  return Array.isArray(response.data) ? response.data as ZohoAttachment[] : [];
}
function inlineImageBody(bodyHtml: string, images: ZohoAttachment[]) {
  return images.reduce((html, image, index) => {
    if (!image.url) throw new Error("Zoho Mail did not return a usable inline-image URL.");
    const src = new URL(image.url, mailBase).toString();
    const token = new RegExp(`<span[^>]*data-ww-inline\\s*=\\s*(["'])${index}\\1[^>]*>[\\s\\S]*?<\\/span>`, "gi");
    return html.replace(token, `<img src="${src}" alt="" />`);
  }, bodyHtml);
}
async function send(input: { toAddress: string; subject: string; bodyHtml: string; files: File[]; inlineImages?: File[]; replyToMessageId?: string; ccAddresses?: string[]; bccAddresses?: string[] }, email?: string) {
  const inlineImages = input.inlineImages ?? [];
  validateAttachments([...input.files, ...inlineImages]);
  const { accountId, fromAddress } = await accessToken(email);
  const [attachments, inlineAttachments] = await Promise.all([
    uploadAttachments(accountId, input.files, false, email),
    uploadAttachments(accountId, inlineImages, true, email),
  ]);
  const bodyHtml = inlineImageBody(input.bodyHtml, inlineAttachments);
  const message = { fromAddress, toAddress: input.toAddress, subject: input.subject, content: bodyHtml, mailFormat: "html", ...(input.ccAddresses?.length ? { ccAddress: input.ccAddresses.join(",") } : {}), ...(input.bccAddresses?.length ? { bccAddress: input.bccAddresses.join(",") } : {}), ...(input.replyToMessageId ? { action: "reply" } : {}), ...([...attachments, ...inlineAttachments].length ? { attachments: [...attachments, ...inlineAttachments] } : {}) };
  const path = input.replyToMessageId ? `/api/accounts/${accountId}/messages/${input.replyToMessageId}` : `/api/accounts/${accountId}/messages`;
  const response = await zohoFetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(message) }, email);
  const data = response.data as { messageId?: string; threadId?: string } | undefined;
  return { messageId: data?.messageId ? String(data.messageId) : undefined, threadId: data?.threadId ? String(data.threadId) : undefined };
}

/** System-only mail from operations@; never use this for learner communication. */
export async function sendZohoEmail(input: { toAddress: string; subject: string; bodyHtml: string; files: File[]; inlineImages?: File[] }) { return (await send(input)).messageId; }
export async function sendZohoEmailAs(email: string, input: { toAddress: string; subject: string; bodyHtml: string; files: File[]; inlineImages?: File[]; replyToMessageId?: string; ccAddresses?: string[]; bccAddresses?: string[] }) { return send(input, email.toLowerCase()); }

function millisToIso(value: unknown) { const number = Number(value); return Number.isFinite(number) ? new Date(number).toISOString() : new Date().toISOString(); }
async function inboxMessages(email?: string, knownMessageIds = new Set<string>()) {
  const { accountId } = await accessToken(email);
  const folders = await zohoFetch(`/api/accounts/${accountId}/folders`, {}, email);
  const folderList = Array.isArray(folders.data) ? folders.data as Array<{ folderId?: string | number; folderType?: string; folderName?: string }> : [];
  const inbox = folderList.find((folder) => folder.folderType?.toLowerCase() === "inbox" || folder.folderName?.toLowerCase() === "inbox");
  if (!inbox?.folderId) throw new Error("Zoho Inbox folder was not found.");
  const messages = await zohoFetch(`/api/accounts/${accountId}/messages/view?folderId=${encodeURIComponent(String(inbox.folderId))}&start=1&limit=200&status=all&includeto=true`, {}, email);
  const list = Array.isArray(messages.data) ? messages.data as Array<Record<string, unknown>> : [];
  const unseen = list.filter((message) => {
    const id = String(message.messageId ?? "");
    return Boolean(id) && !knownMessageIds.has(id);
  });
  return Promise.all(unseen.map(async (message): Promise<ZohoInboxMessage> => {
    const folderId = String(message.folderId ?? inbox.folderId); const messageId = String(message.messageId);
    const content = await zohoFetch(`/api/accounts/${accountId}/folders/${folderId}/messages/${messageId}/content?includeBlockContent=false`, {}, email);
    const data = content.data as { content?: string } | undefined;
    return { messageId, threadId: message.threadId ? String(message.threadId) : undefined, folderId, fromAddress: String(message.fromAddress ?? ""), toAddress: String(message.toAddress ?? email ?? configuredSender), subject: String(message.subject ?? ""), bodyHtml: String(data?.content ?? message.summary ?? ""), receivedAt: millisToIso(message.receivedTime ?? message.receivedtime ?? message.sentDateInGMT), hasAttachment: String(message.hasAttachment ?? "0") !== "0" };
  }));
}

/** Reads new mail addressed to the shared Operations mailbox. The caller owns matching and persistence. */
export async function getSharedOperationsInboxMessages(knownMessageIds: Set<string>) {
  return inboxMessages(undefined, knownMessageIds);
}

export async function getZohoReplies(email: string, reference: string, studentEmail: string, knownMessageIds: Set<string>) {
  const messages = await inboxMessages(email, knownMessageIds);
  const learnerEmail = studentEmail.trim().toLowerCase();
  return messages.filter((message) => message.subject.toLowerCase().includes(reference.toLowerCase()) && message.fromAddress.toLowerCase().includes(learnerEmail));
}
