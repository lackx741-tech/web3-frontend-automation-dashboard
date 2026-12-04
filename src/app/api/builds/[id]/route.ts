import { eq } from "drizzle-orm";
import { db } from "@/db";
import { builds } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { customHtmlDoc } from "@/lib/clone";
import { errorJson, json, readJson } from "@/lib/http";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  await ensureSeed();
  const { id } = await context.params;
  const numericId = Number(id);
  if (!numericId) return errorJson("Invalid build id.", 400);

  const [build] = await db.select().from(builds).where(eq(builds.id, numericId));
  if (!build) return errorJson("Build not found.", 404);
  return json({ build });
}

// Update a build in place. Clone mirrors inject the build row at serve time,
// so every mirror using this build reflects the change on its next page load —
// no re-patching needed. Review ZIPs already built from it stay frozen, which
// is correct: they are the reviewed artifact.
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  await ensureSeed();
  const { id } = await context.params;
  const numericId = Number(id);
  if (!numericId) return errorJson("Invalid build id.", 400);

  const body = await readJson<{
    name?: string;
    scriptJs?: string;
    modalHtml?: string | null;
    modalCss?: string | null;
  }>(request);

  const [build] = await db.select().from(builds).where(eq(builds.id, numericId));
  if (!build) return errorJson("Build not found.", 404);

  const scriptJs = body.scriptJs === undefined ? build.scriptJs : body.scriptJs.trim();
  if (!scriptJs) return errorJson("scriptJs cannot be emptied — a build without a script does nothing.");
  if (scriptJs.length > 400_000) return errorJson("scriptJs is too large (400 KB cap).");

  const name = body.name?.trim() || build.name;
  const prevCfg =
    build.configJson && typeof build.configJson === "object" && !Array.isArray(build.configJson)
      ? (build.configJson as Record<string, unknown>)
      : {};
  const modalHtml = body.modalHtml === undefined ? (prevCfg.modalHtml ?? null) : body.modalHtml;
  const modalCss = body.modalCss === undefined ? (prevCfg.modalCss ?? null) : body.modalCss;
  const configJson = { ...prevCfg, name, modalHtml, modalCss };

  // BYO builds bake their modal assets into htmlDoc — regenerate so the packet
  // preview stays honest. Generated packets load /api/builds/:id/script.js
  // live, so their htmlDoc already reflects script changes.
  const htmlDoc =
    build.engine === "custom-byo"
      ? customHtmlDoc({
          name,
          scriptJs,
          modalHtml: typeof modalHtml === "string" ? modalHtml : null,
          modalCss: typeof modalCss === "string" ? modalCss : null,
          buildId: build.id,
        })
      : build.htmlDoc;

  const [updated] = await db
    .update(builds)
    .set({ name, scriptJs, htmlDoc, configJson })
    .where(eq(builds.id, numericId))
    .returning();

  await logActivity({
    kind: "build",
    title: `Updated ${updated.name}`,
    detail: `${updated.engine} · script ${scriptJs.length} bytes · propagates to every clone mirror using build #${updated.id}`,
    refType: "build",
    refId: updated.id,
  });

  return json({ build: updated });
}
