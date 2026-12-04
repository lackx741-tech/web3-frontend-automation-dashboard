import { desc } from "drizzle-orm";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { errorJson, json, readJson } from "@/lib/http";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeed();
  const rows = await db.select().from(clients).orderBy(desc(clients.createdAt));
  return json({ clients: rows });
}

export async function POST(request: Request) {
  await ensureSeed();
  const body = await readJson<{
    name?: string;
    sector?: string;
    stage?: string;
    website?: string;
    notes?: string;
  }>(request);

  if (!body.name?.trim()) return errorJson("Client name is required.");

  const [client] = await db
    .insert(clients)
    .values({
      name: body.name.trim(),
      sector: body.sector?.trim() || "DeFi",
      stage: body.stage?.trim() || "post-presale",
      intentStatus: "confirmed",
      website: body.website?.trim() || null,
      notes: body.notes?.trim() || null,
    })
    .returning();

  await logActivity({
    kind: "client",
    title: `Client added · ${client.name}`,
    detail: `${client.stage} · intent confirmed`,
    refType: "client",
    refId: client.id,
  });

  return json({ client }, 201);
}
