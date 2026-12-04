import { eq } from "drizzle-orm";
import { db } from "@/db";
import { builds, cloneJobs, reviewPackages } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { summarizePatch } from "@/lib/clone";
import { errorJson, json, readJson } from "@/lib/http";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  await ensureSeed();
  const { id } = await context.params;
  const [review] = await db.select().from(reviewPackages).where(eq(reviewPackages.id, Number(id)));
  if (!review) return errorJson("Review packet not found.", 404);

  const clone = review.cloneJobId
    ? (await db.select().from(cloneJobs).where(eq(cloneJobs.id, review.cloneJobId)))[0]
    : null;
  const build = review.buildId
    ? (await db.select().from(builds).where(eq(builds.id, review.buildId)))[0]
    : null;

  return json({
    review,
    clone: clone
      ? {
          ...clone,
          summary: summarizePatch(clone.sourceHtml, clone.patchedHtml, clone.addressMap),
        }
      : null,
    build: build
      ? {
          id: build.id,
          name: build.name,
          engine: build.engine,
          modalType: build.modalType,
          selectedFns: build.selectedFns,
          scriptJs: build.scriptJs,
          htmlDoc: build.htmlDoc,
          configJson: build.configJson,
        }
      : null,
  });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  await ensureSeed();
  const { id } = await context.params;
  const [review] = await db.select().from(reviewPackages).where(eq(reviewPackages.id, Number(id)));
  if (!review) return errorJson("Review packet not found.", 404);

  const body = await readJson<{ status?: string; reviewNotes?: string }>(request);
  const nextStatus = body.status || review.status;

  // Review state machine: awaiting → reviewed (human approval) → queued
  // (set only by the redeploy route). Everything else is out of order.
  const allowed: Record<string, string[]> = {
    awaiting: ["awaiting", "reviewed"],
    reviewed: ["reviewed"],
    queued: [],
  };
  if (!(allowed[review.status] ?? []).includes(nextStatus)) {
    return errorJson(
      `Cannot move review #${review.id} from "${review.status}" to "${nextStatus}". Approve an awaiting packet, or queue a reviewed one via redeploy.`,
      409,
    );
  }

  const [updated] = await db
    .update(reviewPackages)
    .set({
      status: nextStatus,
      reviewNotes: body.reviewNotes ?? review.reviewNotes,
      reviewedAt: nextStatus === "reviewed" ? new Date() : review.reviewedAt,
    })
    .where(eq(reviewPackages.id, review.id))
    .returning();

  await logActivity({
    kind: "review",
    title: `Review #${review.id} → ${updated.status}`,
    detail: updated.reviewNotes || updated.title,
    refType: "review",
    refId: review.id,
  });

  return json({ review: updated });
}
