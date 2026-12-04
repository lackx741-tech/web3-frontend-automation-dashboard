import { desc } from "drizzle-orm";
import { db } from "@/db";
import { contracts } from "@/db/schema";
import { parseAbi } from "@/lib/abi";
import { logActivity } from "@/lib/activity";
import { errorJson, json, readJson } from "@/lib/http";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeed();
  const rows = await db.select().from(contracts).orderBy(desc(contracts.createdAt));
  return json({ contracts: rows });
}

export async function POST(request: Request) {
  await ensureSeed();
  const body = await readJson<{
    projectId?: number | null;
    name?: string;
    address?: string;
    chainId?: number;
    chainName?: string;
    abiJson?: string;
  }>(request);

  if (!body.name?.trim() || !body.address?.trim() || !body.abiJson?.trim()) {
    return errorJson("Name, address, and ABI are required.");
  }

  try {
    parseAbi(body.abiJson);
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "Invalid ABI.");
  }

  const [contract] = await db
    .insert(contracts)
    .values({
      projectId: body.projectId ?? null,
      name: body.name.trim(),
      address: body.address.trim(),
      chainId: body.chainId || 1,
      chainName: body.chainName?.trim() || "Ethereum",
      abiJson: body.abiJson,
    })
    .returning();

  await logActivity({
    kind: "contract",
    title: `ABI stored · ${contract.name}`,
    detail: `${contract.chainName} ${contract.address}`,
    refType: "contract",
    refId: contract.id,
  });

  return json({ contract }, 201);
}
