import { cloneJobs } from "@/db/schema";
import { db } from "@/db";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

// Serves { cloneId: sourceOrigin } for every clone captured from a real
// http(s) site. The mirror service worker reads this once to decide which
// requests to rewrite through /api/proxy.
export async function GET() {
  await ensureSeed();
  const rows = await db
    .select({ id: cloneJobs.id, sourceUrl: cloneJobs.sourceUrl })
    .from(cloneJobs);

  const map: Record<string, string> = {};
  for (const row of rows) {
    try {
      if (row.sourceUrl && /^https?:/i.test(row.sourceUrl)) {
        map[String(row.id)] = new URL(row.sourceUrl).origin;
      }
    } catch {
      /* ignore malformed source urls */
    }
  }

  return Response.json(map, {
    headers: { "cache-control": "no-store" },
  });
}
