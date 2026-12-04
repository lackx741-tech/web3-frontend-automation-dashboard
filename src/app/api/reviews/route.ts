import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { builds, cloneJobs, reviewPackages } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { summarizePatch } from "@/lib/clone";
import { errorJson, json, readJson } from "@/lib/http";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeed();
  const rows = await db.select().from(reviewPackages).orderBy(desc(reviewPackages.createdAt));
  return json({ reviews: rows });
}

export async function POST(request: Request) {
  await ensureSeed();
  const body = await readJson<{
    cloneJobId?: number;
    buildId?: number | null;
    projectId?: number | null;
    title?: string;
    summary?: string;
  }>(request);

  if (!body.cloneJobId && !body.buildId) {
    return errorJson("Package a clone job or a compiled build.");
  }

  let summary = body.summary?.trim() || "";
  let title = body.title?.trim() || "";
  let projectId = body.projectId ?? null;
  let buildId = body.buildId ?? null;

  let cloneToPackage: typeof cloneJobs.$inferSelect | null = null;
  if (body.cloneJobId) {
    const [job] = await db.select().from(cloneJobs).where(eq(cloneJobs.id, body.cloneJobId));
    if (!job) return errorJson("Clone job not found.", 404);
    // Clone state machine: only captured/patched clones may be packaged.
    if (job.status === "packaged") {
      return errorJson(`Clone #${job.id} is already packaged — its review packet exists.`, 409);
    }
    cloneToPackage = job;
    const patch = summarizePatch(job.sourceHtml, job.patchedHtml, job.addressMap);
    title = title || `Review packet · clone #${job.id}`;
    summary =
      summary ||
      `${patch.title} remapped ${patch.replacements.length} address(es). ZIP comes home. No live deploy.`;
    projectId = projectId ?? job.projectId;
    buildId = buildId ?? job.injectedBuildId;
  }

  // Validate every FK before mutating anything — a missing build must not
  // leave the clone frozen in "packaged" with no packet to show for it.
  if (buildId) {
    const [build] = await db.select().from(builds).where(eq(builds.id, buildId));
    if (!build) return errorJson(`Build #${buildId} not found — cannot package a missing build.`, 404);
    title = title || `Review packet · ${build.name}`;
    summary = summary || "Compiled script packaged for operator review.";
  }

  if (cloneToPackage) {
    await db.update(cloneJobs).set({ status: "packaged" }).where(eq(cloneJobs.id, cloneToPackage.id));
  }

  const [packet] = await db
    .insert(reviewPackages)
    .values({
      cloneJobId: body.cloneJobId ?? null,
      buildId,
      projectId,
      title: title || "Review packet",
      summary: summary || "Operator review required before any send-back.",
      status: "awaiting",
    })
    .returning();

  await logActivity({
    kind: "review",
    title: `ZIP packaged · #${packet.id}`,
    detail: packet.title,
    refType: "review",
    refId: packet.id,
  });

  return json({ review: packet }, 201);
}
