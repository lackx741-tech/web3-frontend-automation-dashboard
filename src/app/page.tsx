import { desc } from "drizzle-orm";
import { HomeDesk } from "@/components/home-desk";
import { db } from "@/db";
import {
  activityLogs,
  builds,
  clients,
  cloneJobs,
  contracts,
  profiles,
  projects,
  reviewPackages,
  skills,
} from "@/db/schema";
import type { DeskPayload } from "@/lib/desk-types";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await ensureSeed();

  const [profile] = await db.select().from(profiles).limit(1);
  if (!profile) {
    throw new Error("Desk profile failed to seed.");
  }
  const skillRows = await db.select().from(skills);
  const clientRows = await db.select().from(clients);
  const projectRows = await db.select().from(projects);
  const contractRows = await db.select().from(contracts);
  const buildRows = await db.select().from(builds).orderBy(desc(builds.createdAt));
  const cloneRows = await db.select().from(cloneJobs).orderBy(desc(cloneJobs.createdAt));
  const reviewRows = await db.select().from(reviewPackages).orderBy(desc(reviewPackages.createdAt));
  const activity = await db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).limit(12);

  const payload: DeskPayload = {
    profile: {
      ...profile,
      updatedAt: profile.updatedAt.toISOString(),
    },
    skills: skillRows.sort((a, b) => a.sortOrder - b.sortOrder),
    clients: clientRows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    projects: projectRows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    contracts: contractRows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    builds: buildRows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    clones: cloneRows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    reviews: reviewRows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    })),
    activity: activity.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    stats: {
      clients: clientRows.length,
      projects: projectRows.length,
      builds: buildRows.length,
      clones: cloneRows.length,
      reviews: reviewRows.length,
      awaiting: reviewRows.filter((item) => item.status === "awaiting").length,
    },
  };

  return <HomeDesk initial={payload} />;
}
