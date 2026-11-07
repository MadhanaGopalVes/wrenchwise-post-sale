import { existsSync } from "node:fs";
import { join } from "node:path";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { readSession } from "@/lib/auth";
import { canAccessOperations } from "@/lib/roles";
import { journeyCharacterManifest } from "@/lib/journey-characters";

/** Reports only whether approved production character files are bundled. */
export async function GET() {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user || !canAccessOperations(user.role)) return NextResponse.json({ characters: {} }, { status: 401 });

  const characters = Object.fromEntries(Object.entries(journeyCharacterManifest).map(([key, asset]) => [key, {
    available: existsSync(join(process.cwd(), "public", asset.productionPath.slice(1))),
    url: asset.productionPath,
  }]));
  return NextResponse.json({ characters });
}
