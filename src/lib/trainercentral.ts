import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

import { database } from "./database.ts";

type CourseMember = { id?: string; courseMembersId?: string; email?: string; userId?: string };
export type TrainerCentralLearnerReports = { engagement: unknown; tests: unknown; fetchedAt: string };
type RuntimeConfig = { domain: string; orgId: string; clientId: string; clientSecret: string; refreshToken: string };
export type TrainerCentralCourse = { courseId: string; courseName: string; subtitle: string; courseUrl: string; publishStatus: string; enrolledCount: number; trainerName: string; syncedAt?: string };

let cachedToken: { value: string; expiresAt: number } | undefined;
const accountsBase = "https://accounts.zoho.in";
const defaultTrainerName = "ComputerScience Webinars";
const localConnectionPath = `${process.cwd()}/.data/trainercentral.json`;
const localCoursesPath = `${process.cwd()}/.data/trainercentral-courses.json`;

function baseConfig() {
  const domain = (process.env.TRAINERCENTRAL_DOMAIN ?? "https://wrench-wise-academy.trainercentral.in").replace(/\/$/, "");
  const orgId = process.env.TRAINERCENTRAL_ORG_ID ?? "60074828312";
  const clientId = process.env.TRAINERCENTRAL_CLIENT_ID;
  const clientSecret = process.env.TRAINERCENTRAL_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error(process.env.NODE_ENV === "production"
      ? "Add TRAINERCENTRAL_CLIENT_ID and TRAINERCENTRAL_CLIENT_SECRET to Vercel Production environment variables, then redeploy."
      : "Add TRAINERCENTRAL_CLIENT_ID and TRAINERCENTRAL_CLIENT_SECRET to .env.local, then restart the local server.");
  }
  const host = new URL(domain).hostname;
  if (!host.endsWith(".trainercentral.com") && !host.endsWith(".trainercentral.in")) throw new Error("TrainerCentral domain must be a trainercentral.com or trainercentral.in academy address.");
  return { domain, orgId, clientId, clientSecret };
}

async function localRefreshToken() {
  if (process.env.NODE_ENV === "production") return undefined;
  try { return String((JSON.parse(await readFile(localConnectionPath, "utf8")) as { refreshToken?: unknown }).refreshToken ?? "") || undefined; }
  catch { return undefined; }
}

async function runtimeConfig(): Promise<RuntimeConfig> {
  const base = baseConfig();
  let refreshToken = process.env.TRAINERCENTRAL_REFRESH_TOKEN;
  const sql = database();
  if (!refreshToken && sql) {
    const [row] = await sql`SELECT refresh_token FROM trainercentral_connection WHERE id = true`;
    refreshToken = row ? String(row.refresh_token) : undefined;
  }
  if (!refreshToken) refreshToken = await localRefreshToken();
  if (!refreshToken) throw new Error("TrainerCentral is not connected yet.");
  return { ...base, refreshToken };
}

export async function isTrainerCentralConfigured() {
  try { await runtimeConfig(); return true; } catch { return false; }
}

async function accessToken() {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
  const { clientId, clientSecret, refreshToken } = await runtimeConfig();
  const body = new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" });
  const response = await fetch(`${accountsBase}/oauth/v2/token`, { method: "POST", body, cache: "no-store" });
  const result = await response.json() as { access_token?: string; expires_in?: number; error?: string };
  if (!response.ok || !result.access_token) throw new Error(`TrainerCentral authorization failed${result.error ? `: ${result.error}` : "."}`);
  const expiresIn = Number(result.expires_in ?? 3_600);
  cachedToken = { value: result.access_token, expiresAt: Date.now() + (expiresIn > 100_000 ? expiresIn : expiresIn * 1_000) };
  return cachedToken.value;
}

async function api(path: string, init?: RequestInit, allowTokenRefresh = true): Promise<unknown> {
  const { domain } = await runtimeConfig();
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await fetch(`${domain}${path}`, { ...init, cache: "no-store", headers: { Authorization: `Zoho-oauthtoken ${await accessToken()}`, "Content-Type": "application/json", ...init?.headers } });
    if (response.status === 401 && allowTokenRefresh) {
      cachedToken = undefined;
      return api(path, init, false);
    }
    if ((response.status === 429 || response.status >= 500) && attempt === 0) continue;
    if (!response.ok) throw new Error(`TrainerCentral request failed (${response.status}). Retry the enrollment.`);
    return response.json();
  }
  throw new Error("TrainerCentral is temporarily unavailable. Retry the enrollment.");
}

export function findCourseMember(result: unknown, email: string): CourseMember | undefined {
  if (!result || typeof result !== "object") return undefined;
  const members = (result as { courseMembers?: unknown }).courseMembers;
  if (!Array.isArray(members)) return undefined;
  return members.find((member): member is CourseMember => Boolean(member && typeof member === "object" && String((member as CourseMember).email ?? "").toLowerCase() === email.toLowerCase()));
}

export function parseCourseCatalog(result: unknown): TrainerCentralCourse[] {
  if (!result || typeof result !== "object") return [];
  const payload = result as { courses?: unknown; courseMembers?: unknown };
  if (!Array.isArray(payload.courses)) return [];
  const sharedMembers = Array.isArray(payload.courseMembers) ? payload.courseMembers : [];
  return payload.courses.flatMap((value) => {
    if (!value || typeof value !== "object") return [];
    const course = value as { id?: unknown; courseId?: unknown; courseName?: unknown; subTitle?: unknown; subtitle?: unknown; courseURL?: unknown; courseUrl?: unknown; publishStatus?: unknown; enrolledCount?: unknown; courseMembers?: unknown };
    const courseId = String(course.courseId ?? course.id ?? "").trim();
    const courseName = String(course.courseName ?? "").trim();
    if (!courseId || !courseName) return [];
    const nestedMembers = Array.isArray(course.courseMembers) ? course.courseMembers : [];
    const members = [...sharedMembers.filter((member) => member && typeof member === "object" && String((member as { courseId?: unknown; course?: unknown }).courseId ?? (member as { course?: unknown }).course ?? "") === courseId), ...nestedMembers];
    const trainerName = [...new Set(members.filter((member) => member && typeof member === "object" && String((member as { role?: unknown }).role) === "1").map((member) => String((member as { name?: unknown }).name ?? "").trim()).filter(Boolean))].join(", ") || defaultTrainerName;
    return [{ courseId, courseName, subtitle: String(course.subTitle ?? course.subtitle ?? ""), courseUrl: String(course.courseURL ?? course.courseUrl ?? ""), publishStatus: String(course.publishStatus ?? ""), enrolledCount: Number(course.enrolledCount ?? 0) || 0, trainerName }];
  });
}

export async function listSyncedTrainerCentralCourses(includeDrafts = false): Promise<TrainerCentralCourse[]> {
  const sql = database();
  if (!sql) {
    if (process.env.NODE_ENV === "production") return [];
    try {
      const courses = JSON.parse(await readFile(localCoursesPath, "utf8")) as TrainerCentralCourse[];
      return courses.filter((course) => includeDrafts || course.publishStatus === "1").sort((left, right) => left.courseName.localeCompare(right.courseName));
    } catch { return []; }
  }
  const rows = includeDrafts
    ? await sql`SELECT course_id, course_name, subtitle, course_url, publish_status, enrolled_count, trainer_name, synced_at FROM trainercentral_courses ORDER BY course_name`
    : await sql`SELECT course_id, course_name, subtitle, course_url, publish_status, enrolled_count, trainer_name, synced_at FROM trainercentral_courses WHERE publish_status = '1' ORDER BY course_name`;
  return rows.map((row) => ({ courseId: String(row.course_id), courseName: String(row.course_name), subtitle: String(row.subtitle), courseUrl: String(row.course_url), publishStatus: String(row.publish_status), enrolledCount: Number(row.enrolled_count), trainerName: String(row.trainer_name), syncedAt: String(row.synced_at) }));
}

export async function syncTrainerCentralCourses() {
  const { orgId } = await runtimeConfig();
  const courses: TrainerCentralCourse[] = [];
  const limit = 100;
  for (let si = 0; si < 5_000; si += limit) {
    const result = await api(`/api/v4/${encodeURIComponent(orgId)}/courses.json?limit=${limit}&si=${si}`);
    const page = parseCourseCatalog(result);
    courses.push(...page);
    const total = Number((result as { meta?: { totalCourseCount?: unknown } })?.meta?.totalCourseCount ?? 0);
    if (page.length < limit || (total > 0 && courses.length >= total)) break;
  }
  if (courses.length === 0) throw new Error("TrainerCentral returned no courses. The existing synchronized catalogue was kept.");
  const sql = database();
  if (!sql) {
    if (process.env.NODE_ENV === "production") throw new Error("Course synchronization requires the production database.");
    await mkdir(`${process.cwd()}/.data`, { recursive: true });
    await writeFile(localCoursesPath, JSON.stringify(courses), { encoding: "utf8", mode: 0o600 });
    return courses.length;
  }
  const syncedAt = new Date().toISOString();
  for (const course of courses) {
    await sql`INSERT INTO trainercentral_courses (course_id, course_name, subtitle, course_url, publish_status, enrolled_count, trainer_name, synced_at) VALUES (${course.courseId}, ${course.courseName}, ${course.subtitle}, ${course.courseUrl}, ${course.publishStatus}, ${course.enrolledCount}, ${course.trainerName}, ${syncedAt}) ON CONFLICT (course_id) DO UPDATE SET course_name = EXCLUDED.course_name, subtitle = EXCLUDED.subtitle, course_url = EXCLUDED.course_url, publish_status = EXCLUDED.publish_status, enrolled_count = EXCLUDED.enrolled_count, trainer_name = EXCLUDED.trainer_name, synced_at = EXCLUDED.synced_at`;
  }
  await sql`DELETE FROM trainercentral_courses WHERE synced_at < ${syncedAt}`;
  return courses.length;
}

function learnerName(fullName: string) {
  const [firstName, ...rest] = fullName.trim().split(/\s+/);
  return { firstName, lastName: rest.join(" ") || firstName };
}

async function membership(courseId: string, email: string) {
  const { orgId } = await runtimeConfig();
  const query = new URLSearchParams({ filter: "3", sort: "1", limit: "20", searchText: email });
  return findCourseMember(await api(`/api/v4/${encodeURIComponent(orgId)}/course/${encodeURIComponent(courseId)}/courseMembers.json?${query}`), email);
}

export async function grantTrainerCentralAccess(input: { courseId: string; email: string; studentName: string }) {
  const existing = await membership(input.courseId, input.email);
  if (existing) return { status: "enrolled" as const, memberId: existing.courseMembersId ?? existing.id ?? "", userId: existing.userId ?? "", alreadyEnrolled: true };
  const { orgId } = await runtimeConfig();
  await api(`/api/v4/${encodeURIComponent(orgId)}/addCourseAttendee.json`, { method: "POST", body: JSON.stringify({ courseAttendee: { email: input.email, ...learnerName(input.studentName), courseId: input.courseId } }) });
  const created = await membership(input.courseId, input.email);
  return { status: created ? "enrolled" as const : "invited" as const, memberId: created?.courseMembersId ?? created?.id ?? "", userId: created?.userId ?? "", alreadyEnrolled: false };
}

/**
 * Retrieves the two documented, read-only learner report endpoints.  The raw
 * response is deliberately kept on the server; callers persist only the
 * small operational summary they need.
 */
export async function getTrainerCentralLearnerReports(input: { courseId: string; courseMemberId: string }): Promise<TrainerCentralLearnerReports> {
  const { orgId } = await runtimeConfig();
  const courseId = encodeURIComponent(input.courseId);
  const memberId = encodeURIComponent(input.courseMemberId);
  const [engagement, tests] = await Promise.all([
    api(`/api/v4/${encodeURIComponent(orgId)}/course/${courseId}/courseMember/${memberId}/courseEngagement.json`),
    api(`/api/v4/${encodeURIComponent(orgId)}/course/${courseId}/courseMember/${memberId}/testReport.json`),
  ]);
  return { engagement, tests, fetchedAt: new Date().toISOString() };
}

export function createTrainerCentralState() { return randomBytes(24).toString("hex"); }

export function trainerCentralStartUrl(state: string, callbackUrl: string) {
  const { clientId } = baseConfig();
  if (!database() && process.env.NODE_ENV === "production") throw new Error("TrainerCentral connection requires the production database.");
  const url = new URL(`${accountsBase}/oauth/v2/auth`);
  url.search = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: callbackUrl, access_type: "offline", prompt: "consent", scope: "TrainerCentral.userapi.READ,TrainerCentral.userapi.CREATE,TrainerCentral.courseapi.READ", state }).toString();
  return url;
}

export async function finishTrainerCentralConnection(code: string, callbackUrl: string) {
  const { clientId, clientSecret } = baseConfig();
  const body = new URLSearchParams({ grant_type: "authorization_code", code, client_id: clientId, client_secret: clientSecret, redirect_uri: callbackUrl });
  const response = await fetch(`${accountsBase}/oauth/v2/token`, { method: "POST", body, cache: "no-store" });
  const result = await response.json() as { refresh_token?: string; error?: string };
  if (!response.ok || !result.refresh_token) throw new Error(result.error ?? "TrainerCentral authorization did not return a refresh token.");
  const sql = database();
  if (sql) await sql`INSERT INTO trainercentral_connection (id, refresh_token, connected_at) VALUES (true, ${result.refresh_token}, now()) ON CONFLICT (id) DO UPDATE SET refresh_token = EXCLUDED.refresh_token, connected_at = now()`;
  else if (process.env.NODE_ENV !== "production") {
    await mkdir(`${process.cwd()}/.data`, { recursive: true });
    await writeFile(localConnectionPath, JSON.stringify({ refreshToken: result.refresh_token }), { encoding: "utf8", mode: 0o600 });
  } else throw new Error("TrainerCentral connection requires the production database.");
  cachedToken = undefined;
}
