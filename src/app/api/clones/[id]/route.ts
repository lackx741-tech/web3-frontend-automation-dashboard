import { eq } from "drizzle-orm";
import { db } from "@/db";
import { builds, cloneJobs } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { addressHits, buildPatchedMirror, summarizePatch, validateAddressMap } from "@/lib/clone";
import { errorJson, json, readJson } from "@/lib/http";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  await ensureSeed();
  const { id } = await context.params;
  const [job] = await db.select().from(cloneJobs).where(eq(cloneJobs.id, Number(id)));
  if (!job) return errorJson("Clone job not found.", 404);
  return json({
    clone: {
      ...job,
      hits: addressHits(job.sourceHtml),
      summary: summarizePatch(job.sourceHtml, job.patchedHtml, job.addressMap),
    },
  });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  await ensureSeed();
  const { id } = await context.params;
  const [job] = await db.select().from(cloneJobs).where(eq(cloneJobs.id, Number(id)));
  if (!job) return errorJson("Clone job not found.", 404);

  // Clone state machine: captured → patched → packaged. A packaged clone is
  // frozen — its patched HTML already shipped inside a review ZIP.
  if (job.status === "packaged") {
    return errorJson(`Clone #${job.id} is already packaged — capture a new clone to change it.`, 409);
  }

  const body = await readJson<{
    addressMap?: Record<string, string>;
    injectBuildId?: number | null;
    notes?: string;
  }>(request);

  const addressMap = body.addressMap ?? job.addressMap;
  const mapError = validateAddressMap(addressMap);
  if (mapError) return errorJson(mapError);

  let injectedBuildId = body.injectBuildId === undefined ? job.injectedBuildId : body.injectBuildId;
  let injectedBuild: typeof builds.$inferSelect | null = null;
  if (injectedBuildId) {
    const [build] = await db.select().from(builds).where(eq(builds.id, injectedBuildId));
    if (!build) return errorJson(`Build #${injectedBuildId} not found — nothing to inject.`, 404);
    injectedBuild = build;
  }

  const patchedHtml = buildPatchedMirror({
    sourceHtml: job.sourceHtml,
    sourceUrl: job.sourceUrl,
    addressMap,
    build: injectedBuild,
  });

  const [updated] = await db
    .update(cloneJobs)
    .set({
      addressMap,
      patchedHtml,
      injectedBuildId,
      notes: body.notes ?? job.notes,
      status: "patched",
    })
    .where(eq(cloneJobs.id, job.id))
    .returning();

  await logActivity({
    kind: "clone",
    title: `Clone #${job.id} patched`,
    detail: "Address map / script inject updated. No deploy.",
    refType: "clone",
    refId: job.id,
  });

  return json({
    clone: {
      ...updated,
      hits: addressHits(updated.sourceHtml),
      summary: summarizePatch(updated.sourceHtml, updated.patchedHtml, updated.addressMap),
    },
  });
}
