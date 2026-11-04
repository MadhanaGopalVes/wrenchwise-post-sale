import ExcelJS from "exceljs";
import { cookies } from "next/headers";

import { collectionHeaders, learnerHeaders } from "@/lib/historic-import";
import { readSession } from "@/lib/auth";

export const runtime = "nodejs";

const samples = [
  ["WW-2026-001", "Aarav Nair", "aarav.nair@example.test", "Certification Program in Artificial Intelligence & Machine Learning", "AIML OCT", "haritha.sales@example.test", "mathiarasan.ops@example.test", "02-Sep-2026", 85000, "EMI", 25000, 10000, 6, "Oct 2026", undefined, undefined, "Onboarded", "05-Sep-2026", "Granted", "Active", undefined, undefined, "Replace mock data"],
  ["WW-2026-002", "Diya Menon", "diya.menon@example.test", "Certification Program in AI-Powered Full Stack Development", "FSD Afternoon", "haritha.sales@example.test", "mathiarasan.ops@example.test", "08-Sep-2026", 72000, "EMI", 24000, 12000, 4, "Oct 2026", undefined, undefined, "Onboarded", "14-Sep-2026", "Invited", "Active", undefined, undefined, "Replace mock data"],
  ["WW-2026-003", "Kabir Shah", "kabir.shah@example.test", "Certification Program in Generative AI & Agentic AI", "GenAI Evening", "madhan.sales@example.test", "mathiarasan.ops@example.test", "11-Sep-2026", 90000, "EMI", 15000, 12500, 6, "Nov 2026", undefined, undefined, "Pending", undefined, "Not granted", "Future onboarding", undefined, undefined, "Replace mock data"],
  ["WW-2026-004", "Meera Iyer", "meera.iyer@example.test", "Certification Program in Artificial Intelligence & Machine Learning", "AIML OCT", "madhan.sales@example.test", "mathiarasan.ops@example.test", "16-Sep-2026", 60000, "EMI", 10000, 10000, 5, "Oct 2026", undefined, undefined, "Not started", undefined, "Not granted", "Dropped off", "Payment issue", "20-Sep-2026", "Replace mock data"],
  ["WW-2026-005", "Riya Kapoor", "riya.kapoor@example.test", "Certification Program in AI-Powered Full Stack Development", "FSD Afternoon", "haritha.sales@example.test", "mathiarasan.ops@example.test", "20-Sep-2026", 78000, "EMI", 39000, 13000, 3, "Oct 2026", undefined, undefined, "Onboarded", "25-Sep-2026", "Granted", "Active", undefined, undefined, "Replace mock data"],
];

export async function GET() {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user || !["admin", "ops_manager"].includes(user.role)) return Response.json({ error: "Operations Manager access is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "WrenchWise";
  const readMe = workbook.addWorksheet("Read me", { views: [{ showGridLines: false }] });
  readMe.addRows([
    ["WrenchWise historic learner & collections import"],
    [],
    ["Use the same workbook for your Zoho Sheets export. Replace every mock row before uploading."],
    [],
    ["1", "Student ID is the only key connecting Collections to Learners."],
    ["2", "Enter the joining / upfront amount once in Learners; do not repeat it in Collections."],
    ["3", "Use Collections only for monthly EMI collections. Different learners can have different months and amounts."],
    ["4", "Dates use DD-MMM-YYYY. Collection month uses MMM YYYY. No time is captured."],
  ]);
  readMe.mergeCells("A1:H1");
  readMe.getCell("A1").font = { bold: true, size: 16, color: { argb: "FFFFFFFF" } };
  readMe.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF075985" } };
  readMe.getColumn(1).width = 12; readMe.getColumn(2).width = 94;

  const learners = workbook.addWorksheet("Learners", { views: [{ state: "frozen", ySplit: 3, showGridLines: false }] });
  learners.mergeCells(1, 1, 1, learnerHeaders.length);
  learners.getCell("A1").value = "Mock learner records below. Student ID is the only collections key. Replace the five rows before uploading.";
  learners.getCell("A1").font = { italic: true, color: { argb: "FF075985" } };
  learners.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE7F4FA" } };
  learners.getRow(3).values = [...learnerHeaders];
  learners.addRows(samples);
  for (let row = 4; row <= 8; row += 1) {
    learners.getCell(row, 15).value = { formula: `K${row}+SUMIF(Collections!A:A,A${row},Collections!D:D)` };
    learners.getCell(row, 16).value = { formula: `I${row}-O${row}` };
  }
  styleSheet(learners, learnerHeaders.length);
  [9, 11, 12, 15, 16].forEach((column) => learners.getColumn(column).numFmt = "₹#,##0");
  learners.getColumn(2).width = 22; learners.getColumn(3).width = 30; learners.getColumn(4).width = 35; learners.getColumn(5).width = 24; learners.getColumn(6).width = 30; learners.getColumn(7).width = 30; learners.getColumn(23).width = 28;

  const collections = workbook.addWorksheet("Collections", { views: [{ state: "frozen", ySplit: 3, showGridLines: false }] });
  collections.mergeCells(1, 1, 1, collectionHeaders.length);
  collections.getCell("A1").value = "Add only monthly collections here. The upfront payment belongs in Learners. Student ID must exactly match a learner row.";
  collections.getCell("A1").font = { italic: true, color: { argb: "FF075985" } };
  collections.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE7F4FA" } };
  collections.getRow(3).values = [...collectionHeaders];
  collections.addRows([
    ["WW-2026-001", "Oct 2026", "05-Oct-2026", 10000, "Paid", "MOCK-UPI-001", "October EMI"],
    ["WW-2026-002", "Oct 2026", "10-Oct-2026", 12000, "Paid", "MOCK-UPI-002", "October EMI"],
    ["WW-2026-002", "Nov 2026", "10-Nov-2026", 6000, "Part paid", "MOCK-UPI-003", "November EMI; remaining amount is pending"],
    ["WW-2026-003", "Nov 2026", undefined, undefined, "Pending", undefined, "No amount collected"],
  ]);
  styleSheet(collections, collectionHeaders.length);
  collections.getColumn(4).numFmt = "₹#,##0"; collections.getColumn(1).width = 18; collections.getColumn(6).width = 24; collections.getColumn(7).width = 38;
  const bytes = await workbook.xlsx.writeBuffer();
  return new Response(bytes, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": "attachment; filename=\"wrenchwise-historic-learner-import-template.xlsx\"", "Cache-Control": "no-store" } });
}

function styleSheet(sheet: ExcelJS.Worksheet, columnCount: number) {
  const header = sheet.getRow(3);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF075985" } };
  header.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  header.height = 36;
  for (let column = 1; column <= columnCount; column += 1) sheet.getColumn(column).width = 18;
}
