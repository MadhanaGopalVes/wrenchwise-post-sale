"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { importAttendanceRows } from "@/lib/trainercentral-learning";
import { listTickets } from "@/lib/tickets";

const maxWorkbookBytes = 5 * 1024 * 1024;

export async function importTrainerCentralAttendance(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (!["admin", "ops_manager", "operations"].includes(user.role)) redirect("/trainercentral?attendanceError=Only+an+Operations+Manager+or+Administrator+can+import+attendance.");
  try {
    const file = formData.get("attendanceWorkbook");
    if (!(file instanceof File) || !file.size || file.size > maxWorkbookBytes) throw new Error("Choose one Attendance workbook between 1 byte and 5 MB.");
    const tickets = await listTickets();
    await importAttendanceRows({ sourceFilename: file.name, buffer: Buffer.from(await file.arrayBuffer()), importedBy: user.email, studentToTicket: new Map(tickets.map((ticket) => [ticket.studentId, { ticketId: ticket.id, courseId: ticket.trainerCentral.courseId || "" }])) });
  } catch (error) {
    redirect(`/trainercentral?attendanceError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to import attendance.")}`);
  }
  redirect("/trainercentral?attendance=imported");
}
