import { desc } from "drizzle-orm";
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
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeed();

  const [profile] = await db.select().from(profiles).limit(1);
  const skillRows = await db.select().from(skills);
  const clientRows = await db.select().from(clients);
  const projectRows = await db.select().from(projects);
  const contractRows = await db.select().from(contracts);
  const buildRows = await db.select().from(builds).orderBy(desc(builds.createdAt));
  const cloneRows = await db.select().from(cloneJobs).orderBy(desc(cloneJobs.createdAt));
  const reviewRows = await db.select().from(reviewPackages).orderBy(desc(reviewPackages.createdAt));
  const activity = await db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).limit(12);

  return Response.json({
    profile,
    skills: skillRows.sort((a, b) => a.sortOrder - b.sortOrder),
    clients: clientRows,
    projects: projectRows,
    contracts: contractRows,
    builds: buildRows,
    clones: cloneRows,
    reviews: reviewRows,
    activity,
    stats: {
      clients: clientRows.length,
      projects: projectRows.length,
      builds: buildRows.length,
      clones: cloneRows.length,
      reviews: reviewRows.length,
      awaiting: reviewRows.filter((item) => item.status === "awaiting").length,
    },
  });
}
