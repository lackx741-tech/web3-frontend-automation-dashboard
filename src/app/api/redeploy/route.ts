import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { redeployJobs, reviewPackages } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { errorJson, json, readJson } from "@/lib/http";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeed();
  const rows = await db.select().from(redeployJobs).orderBy(desc(redeployJobs.createdAt));
  return json({ jobs: rows });
}

export async function POST(request: Request) {
  await ensureSeed();
  const body = await readJson<{ reviewId?: number; destination?: string; notes?: string }>(request);
  if (!body.reviewId) return errorJson("Review packet id is required.");

  const [review] = await db.select().from(reviewPackages).where(eq(reviewPackages.id, body.reviewId));
  if (!review) return errorJson("Review packet not found.", 404);

  // Gate: a human must have moved the review to "reviewed". "awaiting" is
  // unreviewed work; "queued" already has a send-back packet — re-queueing
  // would silently double it.
  if (review.status === "awaiting") {
    return errorJson("Review this ZIP before queueing a send-back packet.", 409);
  }
  if (review.status === "queued") {
    return errorJson(`Review #${review.id} already has a queued send-back packet.`, 409);
  }
  if (review.status !== "reviewed") {
    return errorJson(`Review #${review.id} is in an unknown state "${review.status}" — refusing to queue.`, 409);
  }

  const [job] = await db
    .insert(redeployJobs)
    .values({
      reviewId: review.id,
      status: "packet-ready",
      destination: body.destination?.trim() || "client send-back",
      notes:
        body.notes?.trim() ||
        "Redeploy packet assembled. Operator still performs the actual client handoff. This desk does not push live.",
    })
    .returning();

  await db.update(reviewPackages).set({ status: "queued" }).where(eq(reviewPackages.id, review.id));
  await logActivity({
    kind: "redeploy",
    title: `Send-back queued · review #${review.id}`,
    detail: job.destination || "client send-back",
    refType: "redeploy",
    refId: job.id,
  });

  return json({ job }, 201);
}
