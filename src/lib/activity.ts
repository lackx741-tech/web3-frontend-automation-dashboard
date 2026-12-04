import { db } from "@/db";
import { activityLogs } from "@/db/schema";

export async function logActivity(input: {
  kind: string;
  title: string;
  detail?: string;
  refType?: string;
  refId?: number;
}) {
  const [row] = await db
    .insert(activityLogs)
    .values({
      kind: input.kind,
      title: input.title,
      detail: input.detail ?? null,
      refType: input.refType ?? null,
      refId: input.refId ?? null,
    })
    .returning();
  return row;
}
