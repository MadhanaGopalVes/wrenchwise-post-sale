import ExcelJS from "exceljs";
import { cookies } from "next/headers";

import { readSession } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user || !["admin", "ops_manager", "operations"].includes(user.role)) return Response.json({ error: "Operations Manager access is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const workbook = new ExcelJS.Workbook(); workbook.creator = "WrenchWise";
  const readme = workbook.addWorksheet("Read me");
  readme.addRows([["WrenchWise TrainerCentral attendance import"], [], ["Use one row per learner session. Attendance is not estimated by the portal."], ["Student ID must already exist on a learner ticket."], ["Attendance status: Present, Late, Absent, or Excused. Excused sessions do not lower the percentage."], ["Session date must use YYYY-MM-DD. Duplicate learner/course/session rows are rejected to protect the audit history."]]);
  readme.getColumn(1).width = 108; readme.getCell("A1").font = { bold: true, size: 16 };
  const sheet = workbook.addWorksheet("Attendance", { views: [{ state: "frozen", ySplit: 1 }] });
  const headers = ["Student ID", "Course ID", "Session date", "Session title", "Scheduled minutes", "Attended minutes", "Attendance status"];
  sheet.addRow(headers); sheet.addRow(["WW-2026-001", "123456789", "2026-10-21", "Orientation", 60, 58, "Present"]); sheet.addRow(["WW-2026-001", "123456789", "2026-10-23", "Module 1 live workshop", 90, 70, "Late"]);
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } }; sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF075985" } }; sheet.getRow(1).alignment = { vertical: "middle", wrapText: true };
  for (let column = 1; column <= headers.length; column += 1) sheet.getColumn(column).width = column === 4 ? 34 : 20;
  const bytes = await workbook.xlsx.writeBuffer();
  return new Response(bytes, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": "attachment; filename=\"wrenchwise-trainercentral-attendance-template.xlsx\"", "Cache-Control": "no-store" } });
}
