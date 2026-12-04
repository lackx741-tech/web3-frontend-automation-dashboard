import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { builds, runtimeEvents } from "@/db/schema";
import { errorJson, json, readJson } from "@/lib/http";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeed();
  const events = await db.select().from(runtimeEvents).orderBy(desc(runtimeEvents.createdAt)).limit(40);
  return json({ events });
}

export async function POST(request: Request) {
  await ensureSeed();
  const body = await readJson<{
    buildId?: number;
    eventType?: string;
    payload?: Record<string, unknown>;
  }>(request);

  const eventType = body.eventType?.trim();
  if (!eventType) return errorJson("eventType is required.");
  if (eventType.length > 120) return errorJson("eventType is too long.");

  if (body.buildId) {
    const [build] = await db.select({ id: builds.id }).from(builds).where(eq(builds.id, body.buildId));
    if (!build) return errorJson(`Build #${body.buildId} not found — event has no source.`, 404);
  }

  const [event] = await db
    .insert(runtimeEvents)
    .values({
      buildId: body.buildId ?? null,
      eventType,
      payload: body.payload ?? {},
    })
    .returning();

  return json({ event }, 201);
}
