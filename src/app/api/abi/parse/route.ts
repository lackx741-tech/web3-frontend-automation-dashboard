import { classifyAbi, parseAbi } from "@/lib/abi";
import { errorJson, json, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await readJson<{ abiJson?: string }>(request);
  try {
    const abi = parseAbi(body.abiJson || "");
    return json({ abi, functions: classifyAbi(abi) });
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "Invalid ABI.");
  }
}
