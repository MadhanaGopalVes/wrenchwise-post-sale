import { createHash, randomUUID } from "node:crypto";

import ExcelJS from "exceljs";

import { database } from "./database.ts";
import { getTrainerCentralLearnerReports } from "./trainercentral.ts";

export type LearningCompletion = "completed" | "in_progress" | "not_started" | "unavailable";
export type LearningRisk = "on_track" | "attention" | "critical" | "unavailable";
export type LearningSnapshot = {
  ticketId: string; courseId: string; courseMemberId: string; progressPercent?: number; completedLessons?: number; totalLessons?: number;
  completion: LearningCompletion; completionDate?: string; latestScorePercent?: number; bestScorePercent?: number; testAttemptCount: number;
  passedAssessmentCount: number; totalAssessmentCount: number; lastActivityAt?: string; sourceStatus: "synced" | "unavailable" | "failed"; lastError?: string; syncedAt: string;
};
export type AttendanceRecord = { ticketId: string; courseId: string; sessionDate: string; sessionTitle: string; scheduledMinutes: number; attendedMinutes: number; status: "present" | "late" | "absent" | "excused" };
export type AttendanceSummary = { scheduledSessions: number; attendedSessions: number; absentSessions: number; attendancePercent?: number; scheduledMinutes: number; attendedMinutes: number };
export type AttendanceImportIssue = { row: number; field: string; message: string };

const headers = ["Student ID", "Course ID", "Session date", "Session title", "Scheduled minutes", "Attended minutes", "Attendance status"] as const;
const numberValue = (value: unknown) => { const number = Number(value); return Number.isFinite(number) ? number : undefined; };
const textValue = (value: ExcelJS.CellValue | undefined) => value instanceof Date ? value.toISOString().slice(0, 10) : typeof value === "object" && value && "text" in value ? String(value.text ?? "").trim() : String(value ?? "").trim();
const dateValue = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ? value : undefined;
const boundedPercent = (value: unknown) => { const number = numberValue(value); return number === undefined || number < 0 || number > 100 ? undefined : Math.round(number * 100) / 100; };
const nested = (input: unknown, keys: string[]): unknown => {
  if (!input || typeof input !== "object") return undefined;
  const object = input as Record<string, unknown>;
  for (const key of keys) if (object[key] !== undefined && object[key] !== null && object[key] !== "") return object[key];
  for (const value of Object.values(object)) { const found = nested(value, keys); if (found !== undefined) return found; }
  return undefined;
};
const allNested = (input: unknown, key: string): unknown[] => {
  if (!input || typeof input !== "object") return [];
  const value = input as Record<string, unknown>; const direct = value[key];
  return [...(Array.isArray(direct) ? direct : []), ...Object.values(value).flatMap((child) => allNested(child, key))];
};

/** Converts documented TrainerCentral report variants into one stable, small snapshot. */
export function summarizeTrainerCentralReports(engagement: unknown, tests: unknown, fetchedAt = new Date().toISOString()): Omit<LearningSnapshot, "ticketId" | "courseId" | "courseMemberId"> {
  const progressPercent = boundedPercent(nested(engagement, ["completionPercentage", "completedPercentage", "courseCompletionPercentage", "progressPercentage", "progress"]));
  const completedLessons = numberValue(nested(engagement, ["completedLessons", "completedLessonCount", "completedCount"]));
  const totalLessons = numberValue(nested(engagement, ["totalLessons", "totalLessonCount", "lessonCount"]));
  const completed = Boolean(nested(engagement, ["courseCompleted", "isCompleted", "completed"]));
  const completionDate = String(nested(engagement, ["courseCompletedDate", "completedDate", "completionDate"]) ?? "").slice(0, 10) || undefined;
  const testRows = [...allNested(tests, "testReports"), ...allNested(tests, "tests"), ...allNested(tests, "testReport")];
  const scores = testRows.map((row) => boundedPercent(nested(row, ["percentage", "scorePercentage", "score", "marksPercentage"]))).filter((value): value is number => value !== undefined);
  const passedAssessmentCount = testRows.filter((row) => Boolean(nested(row, ["isPassed", "passed", "passStatus"]))).length;
  const latestScorePercent = scores.at(-1);
  return {
    progressPercent, completedLessons: completedLessons === undefined ? undefined : Math.round(completedLessons), totalLessons: totalLessons === undefined ? undefined : Math.round(totalLessons),
    completion: completed || progressPercent === 100 ? "completed" : progressPercent && progressPercent > 0 ? "in_progress" : "not_started", completionDate,
    latestScorePercent, bestScorePercent: scores.length ? Math.max(...scores) : undefined, testAttemptCount: testRows.length, passedAssessmentCount, totalAssessmentCount: testRows.length,
    lastActivityAt: String(nested(engagement, ["lastAccessedTime", "lastActivityAt", "lastAccessedDate"]) ?? "") || undefined, sourceStatus: "synced", syncedAt: fetchedAt,
  };
}

export function summariseAttendance(records: AttendanceRecord[]): AttendanceSummary {
  const relevant = records.filter((record) => record.status !== "excused");
  const attended = relevant.filter((record) => record.status === "present" || record.status === "late");
  const scheduledMinutes = relevant.reduce((sum, record) => sum + record.scheduledMinutes, 0);
  const attendedMinutes = attended.reduce((sum, record) => sum + Math.min(record.attendedMinutes, record.scheduledMinutes), 0);
  return { scheduledSessions: relevant.length, attendedSessions: attended.length, absentSessions: relevant.filter((record) => record.status === "absent").length, attendancePercent: scheduledMinutes ? Math.round(attendedMinutes / scheduledMinutes * 10_000) / 100 : undefined, scheduledMinutes, attendedMinutes };
}

export function learningRisk(snapshot?: Pick<LearningSnapshot, "sourceStatus" | "progressPercent" | "latestScorePercent" | "completion">, attendance?: AttendanceSummary): LearningRisk {
  if (!snapshot || snapshot.sourceStatus !== "synced") return "unavailable";
  if (attendance?.attendancePercent !== undefined && attendance.attendancePercent < 60) return "critical";
  if (snapshot.latestScorePercent !== undefined && snapshot.latestScorePercent < 50) return "critical";
  if (attendance?.attendancePercent !== undefined && attendance.attendancePercent < 75) return "attention";
  if (snapshot.latestScorePercent !== undefined && snapshot.latestScorePercent < 60) return "attention";
  if (snapshot.completion !== "completed" && (snapshot.progressPercent ?? 0) === 0) return "attention";
  return "on_track";
}

export async function parseAttendanceWorkbook(buffer: Buffer): Promise<{ rows: Array<AttendanceRecord & { studentId: string }>; issues: AttendanceImportIssue[] }> {
  const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(buffer as never);
  const sheet = workbook.getWorksheet("Attendance"); const issues: AttendanceImportIssue[] = [];
  if (!sheet) return { rows: [], issues: [{ row: 1, field: "Worksheet", message: "Worksheet named Attendance is required." }] };
  const map = new Map(Array.from({ length: sheet.columnCount }, (_, index) => [textValue(sheet.getRow(1).getCell(index + 1).value).toLowerCase(), index + 1]));
  for (const header of headers) if (!map.has(header.toLowerCase())) issues.push({ row: 1, field: header, message: "This required column is missing or renamed." });
  if (issues.length) return { rows: [], issues };
  const cell = (row: ExcelJS.Row, header: typeof headers[number]) => textValue(row.getCell(map.get(header.toLowerCase())!).value);
  const rows: Array<AttendanceRecord & { studentId: string }> = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber); const studentId = cell(row, "Student ID"); if (!studentId) continue;
    const courseId = cell(row, "Course ID"); const sessionDate = dateValue(cell(row, "Session date")); const sessionTitle = cell(row, "Session title");
    const scheduledMinutes = numberValue(cell(row, "Scheduled minutes")); const attendedMinutes = numberValue(cell(row, "Attended minutes")); const status = cell(row, "Attendance status").toLowerCase();
    if (!courseId || !sessionDate || !sessionTitle || scheduledMinutes === undefined || attendedMinutes === undefined || !["present", "late", "absent", "excused"].includes(status) || scheduledMinutes < 0 || attendedMinutes < 0 || attendedMinutes > scheduledMinutes) { issues.push({ row: rowNumber, field: "Attendance row", message: "Provide learner, course, valid ISO session date, title, valid minutes, and Present/Late/Absent/Excused status." }); continue; }
    rows.push({ studentId, ticketId: "", courseId, sessionDate, sessionTitle, scheduledMinutes: Math.round(scheduledMinutes), attendedMinutes: Math.round(attendedMinutes), status: status as AttendanceRecord["status"] });
  }
  return { rows, issues };
}

export async function refreshLearningSnapshot(input: { ticketId: string; courseId: string; courseMemberId: string }) {
  const sql = database(); if (!sql) throw new Error("Learning analytics requires the production database.");
  const reports = await getTrainerCentralLearnerReports({ courseId: input.courseId, courseMemberId: input.courseMemberId });
  const snapshot: LearningSnapshot = { ticketId: input.ticketId, courseId: input.courseId, courseMemberId: input.courseMemberId, ...summarizeTrainerCentralReports(reports.engagement, reports.tests, reports.fetchedAt) };
  await sql`INSERT INTO trainercentral_learning_snapshots (ticket_id, course_id, course_member_id, progress_percent, completed_lessons, total_lessons, completion, completion_date, latest_score_percent, best_score_percent, test_attempt_count, passed_assessment_count, total_assessment_count, last_activity_at, source_status, last_error, synced_at) VALUES (${snapshot.ticketId}, ${snapshot.courseId}, ${snapshot.courseMemberId}, ${snapshot.progressPercent ?? null}, ${snapshot.completedLessons ?? null}, ${snapshot.totalLessons ?? null}, ${snapshot.completion}, ${snapshot.completionDate ?? null}, ${snapshot.latestScorePercent ?? null}, ${snapshot.bestScorePercent ?? null}, ${snapshot.testAttemptCount}, ${snapshot.passedAssessmentCount}, ${snapshot.totalAssessmentCount}, ${snapshot.lastActivityAt ?? null}, ${snapshot.sourceStatus}, null, ${snapshot.syncedAt}) ON CONFLICT (ticket_id) DO UPDATE SET course_id = EXCLUDED.course_id, course_member_id = EXCLUDED.course_member_id, progress_percent = EXCLUDED.progress_percent, completed_lessons = EXCLUDED.completed_lessons, total_lessons = EXCLUDED.total_lessons, completion = EXCLUDED.completion, completion_date = EXCLUDED.completion_date, latest_score_percent = EXCLUDED.latest_score_percent, best_score_percent = EXCLUDED.best_score_percent, test_attempt_count = EXCLUDED.test_attempt_count, passed_assessment_count = EXCLUDED.passed_assessment_count, total_assessment_count = EXCLUDED.total_assessment_count, last_activity_at = EXCLUDED.last_activity_at, source_status = EXCLUDED.source_status, last_error = null, synced_at = EXCLUDED.synced_at`;
  return snapshot;
}

export async function getLearningData(ticketIds: string[]) {
  const sql = database(); const snapshots = new Map<string, LearningSnapshot>(); const attendance = new Map<string, AttendanceSummary>();
  if (!sql || !ticketIds.length) return { snapshots, attendance };
  try {
    const [snapshotRows, attendanceRows] = await Promise.all([sql`SELECT * FROM trainercentral_learning_snapshots`, sql`SELECT ticket_id, course_id, session_date, session_title, scheduled_minutes, attended_minutes, status FROM trainercentral_attendance_records`]);
    for (const row of snapshotRows) if (ticketIds.includes(String(row.ticket_id))) snapshots.set(String(row.ticket_id), { ticketId: String(row.ticket_id), courseId: String(row.course_id), courseMemberId: String(row.course_member_id), progressPercent: row.progress_percent === null ? undefined : Number(row.progress_percent), completedLessons: row.completed_lessons === null ? undefined : Number(row.completed_lessons), totalLessons: row.total_lessons === null ? undefined : Number(row.total_lessons), completion: String(row.completion) as LearningCompletion, completionDate: row.completion_date ? String(row.completion_date).slice(0, 10) : undefined, latestScorePercent: row.latest_score_percent === null ? undefined : Number(row.latest_score_percent), bestScorePercent: row.best_score_percent === null ? undefined : Number(row.best_score_percent), testAttemptCount: Number(row.test_attempt_count), passedAssessmentCount: Number(row.passed_assessment_count), totalAssessmentCount: Number(row.total_assessment_count), lastActivityAt: row.last_activity_at ? String(row.last_activity_at) : undefined, sourceStatus: String(row.source_status) as LearningSnapshot["sourceStatus"], lastError: row.last_error ? String(row.last_error) : undefined, syncedAt: String(row.synced_at) });
    const grouped = new Map<string, AttendanceRecord[]>(); for (const row of attendanceRows) { const ticketId = String(row.ticket_id); if (!ticketIds.includes(ticketId)) continue; const list = grouped.get(ticketId) ?? []; list.push({ ticketId, courseId: String(row.course_id), sessionDate: String(row.session_date).slice(0, 10), sessionTitle: String(row.session_title), scheduledMinutes: Number(row.scheduled_minutes), attendedMinutes: Number(row.attended_minutes), status: String(row.status) as AttendanceRecord["status"] }); grouped.set(ticketId, list); }
    for (const [ticketId, records] of grouped) attendance.set(ticketId, summariseAttendance(records));
  } catch (error) { const code = typeof error === "object" && error && "code" in error ? String(error.code) : ""; if (code !== "42P01") throw error; }
  return { snapshots, attendance };
}

export async function importAttendanceRows(input: { sourceFilename: string; buffer: Buffer; importedBy: string; studentToTicket: Map<string, { ticketId: string; courseId: string }> }) {
  const sql = database(); if (!sql) throw new Error("Attendance import requires the production database.");
  const parsed = await parseAttendanceWorkbook(input.buffer); if (parsed.issues.length) throw new Error(parsed.issues.slice(0, 3).map((issue) => `Row ${issue.row}: ${issue.message}`).join(" "));
  const rows = parsed.rows.map((row) => ({ ...row, ticketId: input.studentToTicket.get(row.studentId)?.ticketId ?? "", expectedCourseId: input.studentToTicket.get(row.studentId)?.courseId ?? "" })); const missing = rows.filter((row) => !row.ticketId); if (missing.length) throw new Error(`${missing.length} attendance row(s) use a Student ID that does not belong to a learner ticket.`);
  const wrongCourse = rows.filter((row) => !row.expectedCourseId || row.expectedCourseId !== row.courseId); if (wrongCourse.length) throw new Error(`${wrongCourse.length} attendance row(s) do not match the learner's confirmed TrainerCentral course.`);
  const hash = createHash("sha256").update(input.buffer).digest("hex"); const [existing] = await sql`SELECT id FROM trainercentral_attendance_imports WHERE source_sha256 = ${hash}`; if (existing) throw new Error("This exact attendance workbook was already imported.");
  const keys = new Set<string>(); for (const row of rows) { const key = `${row.ticketId}\u0000${row.courseId}\u0000${row.sessionDate}\u0000${row.sessionTitle.toLowerCase()}`; if (keys.has(key)) throw new Error(`The workbook repeats ${row.studentId}'s ${row.sessionDate} session. Keep exactly one row per learner session.`); keys.add(key); const [duplicate] = await sql`SELECT id FROM trainercentral_attendance_records WHERE ticket_id = ${row.ticketId} AND course_id = ${row.courseId} AND session_date = ${row.sessionDate} AND session_title = ${row.sessionTitle}`; if (duplicate) throw new Error(`Attendance already exists for ${row.studentId} on ${row.sessionDate} (${row.sessionTitle}). Existing attendance is protected; do not import it twice.`); }
  const importId = randomUUID(); await sql`INSERT INTO trainercentral_attendance_imports (id, source_filename, source_sha256, row_count, imported_by) VALUES (${importId}, ${input.sourceFilename}, ${hash}, ${rows.length}, ${input.importedBy})`;
  for (const row of rows) await sql`INSERT INTO trainercentral_attendance_records (id, import_id, ticket_id, course_id, session_date, session_title, scheduled_minutes, attended_minutes, status) VALUES (${randomUUID()}, ${importId}, ${row.ticketId}, ${row.courseId}, ${row.sessionDate}, ${row.sessionTitle}, ${row.scheduledMinutes}, ${row.attendedMinutes}, ${row.status})`;
  return rows.length;
}
