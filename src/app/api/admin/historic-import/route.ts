import { cookies } from "next/headers";

import { importHistoricData, validateHistoricImport } from "@/lib/historic-import";
import { readSession } from "@/lib/auth";
import { rejectUntrustedMutation } from "@/lib/request-security";
import { rejectRateLimitedRequest, routeRateLimits } from "@/lib/request-rate-limit";
import { assertSafeXlsxWorkbook } from "@/lib/workbook-upload-security";

export const runtime = "nodejs";
export const maxDuration = 30;

const maxWorkbookBytes = 5 * 1024 * 1024;

function message(error: unknown) { return error instanceof Error ? error.message : "Unable to process this workbook."; }

export async function POST(request: Request) {
  const rejected = rejectUntrustedMutation(request); if (rejected) return rejected;
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user || !["admin", "ops_manager"].includes(user.role)) return Response.json({ error: "Administrator or Operations Manager access is required." }, { status: 403 });
  const limited = await rejectRateLimitedRequest(request, "historic-upload", routeRateLimits.historicUpload); if (limited) return limited;
  try {
    const form = await request.formData();
    const mode = String(form.get("mode") ?? "preview");
    const file = form.get("workbook");
    if (!(file instanceof File)) return Response.json({ error: "Choose the completed Excel workbook first." }, { status: 400 });
    if (!file.name.toLowerCase().endsWith(".xlsx")) return Response.json({ error: "Upload the approved .xlsx Excel template." }, { status: 400 });
    if (!file.size || file.size > maxWorkbookBytes) return Response.json({ error: "Workbook must be between 1 byte and 5 MB." }, { status: 400 });
    const bytes = Buffer.from(await file.arrayBuffer());
    assertSafeXlsxWorkbook(bytes);
    const { parsed, preview } = await validateHistoricImport(bytes);
    if (mode === "preview") return Response.json({ preview });
    if (mode !== "confirm") return Response.json({ error: "Unknown import operation." }, { status: 400 });
    if (!preview.valid) return Response.json({ error: "Correct the listed validation issues before confirming the import.", preview }, { status: 422 });
    const result = await importHistoricData(parsed, file.name, user.email);
    return Response.json({ result });
  } catch (error) {
    return Response.json({ error: message(error) }, { status: 400 });
  }
}
