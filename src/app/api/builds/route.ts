import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { builds, contracts, projects } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { customHtmlDoc } from "@/lib/clone";
import { errorJson, json, readJson } from "@/lib/http";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeed();
  const rows = await db.select().from(builds).orderBy(desc(builds.createdAt));
  return json({
    builds: rows.map((row) => ({
      ...row,
      scriptJs: row.scriptJs,
      htmlDoc: row.htmlDoc,
    })),
  });
}

// Register a bring-your-own build: the operator's own modal markup + CSS +
// transaction script, stored as a normal build so it flows through clone
// injection, review packaging, and the mirror exactly like a compiled packet.
export async function POST(request: Request) {
  await ensureSeed();
  const body = await readJson<{
    name?: string;
    scriptJs?: string;
    modalHtml?: string;
    modalCss?: string;
    projectId?: number | null;
    contractId?: number | null;
  }>(request);

  const scriptJs = body.scriptJs?.trim() || "";
  if (!scriptJs) return errorJson("scriptJs is required — paste your transaction script.");
  if (scriptJs.length > 400_000) return errorJson("scriptJs is too large (400 KB cap).");

  if (body.projectId) {
    const [row] = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, body.projectId));
    if (!row) return errorJson(`Project #${body.projectId} not found.`, 404);
  }
  if (body.contractId) {
    const [row] = await db.select({ id: contracts.id }).from(contracts).where(eq(contracts.id, body.contractId));
    if (!row) return errorJson(`Contract #${body.contractId} not found.`, 404);
  }

  const name = body.name?.trim() || "Custom integration";
  const modalHtml = body.modalHtml?.trim() || null;
  const modalCss = body.modalCss?.trim() || null;
  const configJson = {
    name,
    custom: true,
    modalHtml,
    modalCss,
    contractId: body.contractId ?? null,
    projectId: body.projectId ?? null,
  };

  const [inserted] = await db
    .insert(builds)
    .values({
      projectId: body.projectId ?? null,
      contractId: body.contractId ?? null,
      name,
      engine: "custom-byo",
      modalType: "custom",
      selectedFns: [],
      scriptJs,
      htmlDoc: customHtmlDoc({ name, scriptJs, modalHtml, modalCss }),
      configJson,
    })
    .returning();

  const scriptUrl = `${new URL(request.url).origin}/api/builds/${inserted.id}/script.js`;

  await logActivity({
    kind: "build",
    title: `Registered ${inserted.name}`,
    detail: `custom-byo · ${scriptJs.length} bytes · ${modalHtml ? "modal attached" : "no modal"}`,
    refType: "build",
    refId: inserted.id,
  });

  return json({ build: inserted, scriptUrl }, 201);
}
