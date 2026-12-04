import { eq } from "drizzle-orm";
import { db } from "@/db";
import { builds } from "@/db/schema";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

// Public, unauthenticated by design: this is what a client's live website
// loads via <script src=".../api/builds/:id/script.js">. Builds are
// immutable (compiling again inserts a new row), so the response is safe to
// cache hard and forever once served.
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  await ensureSeed();
  const { id } = await context.params;
  const numericId = Number(id);

  if (!numericId) {
    return new Response("// invalid build id", {
      status: 400,
      headers: { "content-type": "application/javascript; charset=utf-8" },
    });
  }

  const [build] = await db.select().from(builds).where(eq(builds.id, numericId));

  if (!build) {
    return new Response("// build not found", {
      status: 404,
      headers: { "content-type": "application/javascript; charset=utf-8" },
    });
  }

  return new Response(build.scriptJs, {
    status: 200,
    headers: {
      "content-type": "application/javascript; charset=utf-8",
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}
