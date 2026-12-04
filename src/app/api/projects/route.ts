import { desc } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { errorJson, json, readJson } from "@/lib/http";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeed();
  const rows = await db.select().from(projects).orderBy(desc(projects.createdAt));
  return json({ projects: rows });
}

export async function POST(request: Request) {
  await ensureSeed();
  const body = await readJson<{
    clientId?: number;
    name?: string;
    kind?: string;
    status?: string;
    chain?: string;
    sourceUrl?: string;
    notes?: string;
  }>(request);

  if (!body.clientId || !body.name?.trim()) {
    return errorJson("Client and project name are required.");
  }

  const [project] = await db
    .insert(projects)
    .values({
      clientId: body.clientId,
      name: body.name.trim(),
      kind: body.kind?.trim() || "staking",
      status: body.status?.trim() || "compile",
      chain: body.chain?.trim() || "Ethereum",
      sourceUrl: body.sourceUrl?.trim() || null,
      notes: body.notes?.trim() || null,
    })
    .returning();

  await logActivity({
    kind: "project",
    title: `Project opened · ${project.name}`,
    detail: `${project.kind} · ${project.chain}`,
    refType: "project",
    refId: project.id,
  });

  return json({ project }, 201);
}
