import { eq } from "drizzle-orm";
import { db } from "@/db";
import { builds, cloneJobs } from "@/db/schema";
import { buildPatchedMirror, prepareMirrorHtml } from "@/lib/clone";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

// Serves the patched clone as a live page. The HTML is rebuilt at serve time
// from sourceHtml + addressMap + the CURRENT build row — so runtime updates
// (wallet modal, dep pins, bootstrap) and build edits propagate to every
// clone mirror on next load. clone_jobs.patchedHtml stays the frozen snapshot
// that review ZIPs are built from. The <base> tag pins every relative
// asset/link to the source origin; review tool only, nothing deploys from it.
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  await ensureSeed();
  const { id } = await context.params;
  const numericId = Number(id);

  if (!numericId) {
    return new Response("invalid clone id", { status: 400, headers: { "content-type": "text/plain" } });
  }

  const [job] = await db.select().from(cloneJobs).where(eq(cloneJobs.id, numericId));
  if (!job) {
    return new Response("clone not found", { status: 404, headers: { "content-type": "text/plain" } });
  }

  const [build] = job.injectedBuildId
    ? await db.select().from(builds).where(eq(builds.id, job.injectedBuildId))
    : [undefined];

  // If the injected build row was deleted, fall back to the frozen snapshot so
  // the mirror still renders what was last patched instead of going silent.
  const liveHtml =
    job.injectedBuildId && !build
      ? job.patchedHtml
      : buildPatchedMirror({
          sourceHtml: job.sourceHtml,
          sourceUrl: job.sourceUrl,
          addressMap: job.addressMap,
          build: build
            ? {
                id: build.id,
                scriptJs: build.scriptJs,
                configJson:
                  build.configJson && typeof build.configJson === "object" && !Array.isArray(build.configJson)
                    ? (build.configJson as Record<string, unknown>)
                    : null,
              }
            : null,
        });

  // <base href> pins relative URLs to the source origin — including our own
  // /api/proxy paths — so proxied assets must carry the serving origin
  // explicitly to resolve against this desk, not the client site.
  const mirrorOrigin = new URL(request.url).origin;
  return new Response(prepareMirrorHtml(liveHtml, job.sourceUrl, mirrorOrigin, job.id), {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
