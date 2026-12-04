import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { errorJson, json, readJson } from "@/lib/http";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeed();
  const [profile] = await db.select().from(profiles).limit(1);
  return json({ profile });
}

export async function PUT(request: Request) {
  await ensureSeed();
  const body = await readJson<{
    name?: string;
    title?: string;
    tagline?: string;
    bio?: string;
    location?: string;
    email?: string;
    availability?: string;
  }>(request);

  const [current] = await db.select().from(profiles).limit(1);
  if (!current) return errorJson("Profile missing.", 404);

  const [profile] = await db
    .update(profiles)
    .set({
      name: body.name?.trim() || current.name,
      title: body.title?.trim() || current.title,
      tagline: body.tagline?.trim() || current.tagline,
      bio: body.bio?.trim() || current.bio,
      location: body.location?.trim() || current.location,
      email: body.email?.trim() || current.email,
      availability: body.availability?.trim() || current.availability,
      updatedAt: new Date(),
    })
    .where(eq(profiles.id, current.id))
    .returning();

  return json({ profile });
}
