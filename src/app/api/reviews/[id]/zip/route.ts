import { eq } from "drizzle-orm";
import { db } from "@/db";
import { builds, cloneJobs, reviewPackages } from "@/db/schema";
import { errorJson } from "@/lib/http";
import { ensureSeed } from "@/lib/seed";
import { buildReviewZip, zipFilename } from "@/lib/zip";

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

  const sourceHtml = clone?.sourceHtml || build?.htmlDoc || "<!doctype html><title>Empty</title>";
  const patchedHtml = clone?.patchedHtml || build?.htmlDoc || sourceHtml;
  const scriptJs = build?.scriptJs || null;
  const wagmiModule =
    build && typeof build.configJson.wagmiModule === "string" ? build.configJson.wagmiModule : null;

  const zip = await buildReviewZip({
    title: review.title,
    summary: review.summary,
    sourceHtml,
    patchedHtml,
    scriptJs,
    wagmiModule,
    addressMap: clone?.addressMap ?? {},
    configJson: build?.configJson ?? null,
    reviewNotes: review.reviewNotes,
  });

  return new Response(zip, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${zipFilename(review.title, review.id)}"`,
    },
  });
}
