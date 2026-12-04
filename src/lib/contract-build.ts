import { eq } from "drizzle-orm";
import { db } from "@/db";
import { builds, contracts } from "@/db/schema";
import { classifyAbi, defaultModalCopy, isEvmAddress, parseAbi } from "@/lib/abi";
import { logActivity } from "@/lib/activity";
import { compilePacket } from "@/lib/generator";
import type { ModalConfig } from "@/lib/types";

// Contract → compiled build, shared by POST /api/generate and the clone
// one-shot (connect.contract). A stored contract row supplies ABI, address,
// and chain by convention; inline fields may still override it.

export interface ContractBuildInput {
  contractId?: number | null;
  abiJson?: string;
  address?: string;
  chainId?: number;
  chainName?: string;
  contractName?: string;
  name?: string;
  selectedFns?: string[];
  engine?: string;
  modalType?: string;
  modal?: Partial<ModalConfig>;
  projectId?: number | null;
  saveContract?: boolean;
  rpcUrl?: string;
  origin: string;
}

export type ContractBuildResult =
  | {
      ok: true;
      build: typeof builds.$inferSelect;
      scriptUrl: string;
      packet: ReturnType<typeof compilePacket>;
      functions: ReturnType<typeof classifyAbi>;
    }
  | { ok: false; error: string; status?: number };

export async function buildFromContract(input: ContractBuildInput): Promise<ContractBuildResult> {
  let storedContract: typeof contracts.$inferSelect | null = null;
  if (input.contractId) {
    const [row] = await db.select().from(contracts).where(eq(contracts.id, input.contractId));
    if (!row) return { ok: false, error: `Contract #${input.contractId} not found.`, status: 404 };
    storedContract = row;
  }

  const abiJson = input.abiJson?.trim() || storedContract?.abiJson || "";
  const address = input.address?.trim() || storedContract?.address || "";
  if (!abiJson) return { ok: false, error: "ABI is required — pass abiJson or a contractId with one stored." };
  if (!address) return { ok: false, error: "Contract address is required." };
  if (!isEvmAddress(address)) return { ok: false, error: `"${address}" is not a valid EVM contract address.` };

  let abi;
  try {
    abi = parseAbi(abiJson);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid ABI." };
  }

  const parsed = classifyAbi(abi);
  const writes = parsed.filter((fn) => fn.kind !== "read").map((fn) => fn.name);
  const selected = (input.selectedFns?.length ? input.selectedFns : writes).filter((name) =>
    parsed.some((fn) => fn.name === name),
  );

  if (!selected.length) {
    return { ok: false, error: "Select at least one function to compile." };
  }

  const contractName = input.contractName?.trim() || storedContract?.name || "ClientContract";
  const chainId = input.chainId || storedContract?.chainId || 1;
  const chainName = input.chainName?.trim() || storedContract?.chainName || "Ethereum";
  const projectId = input.projectId ?? storedContract?.projectId ?? null;
  const modalType = input.modalType || "confirm-write";
  const defaults = defaultModalCopy(modalType, contractName);

  const packet = compilePacket({
    name: input.name?.trim() || `${contractName} packet`,
    contractName,
    address,
    chainId,
    chainName,
    abi,
    selectedFns: selected,
    engine: input.engine || "ethers-v5-injected",
    modalType,
    modal: {
      ...defaults,
      ...input.modal,
      title: input.modal?.title?.trim() || defaults.title,
      subtitle: input.modal?.subtitle?.trim() || defaults.subtitle,
      confirmLabel: input.modal?.confirmLabel?.trim() || defaults.confirmLabel,
      cancelLabel: input.modal?.cancelLabel?.trim() || defaults.cancelLabel,
      riskCopy: input.modal?.riskCopy?.trim() || defaults.riskCopy,
      showSimulation: input.modal?.showSimulation ?? defaults.showSimulation,
      showGas: input.modal?.showGas ?? defaults.showGas,
    },
    backendUrl: input.origin,
    rpcUrl: input.rpcUrl,
    projectId,
    contractId: storedContract?.id ?? null,
  });

  let contractId = storedContract?.id ?? null;
  if (input.saveContract && !contractId) {
    const [stored] = await db
      .insert(contracts)
      .values({ projectId, name: contractName, address, chainId, chainName, abiJson })
      .returning();
    contractId = stored.id;
  }

  const [inserted] = await db
    .insert(builds)
    .values({
      projectId,
      contractId,
      name: packet.configJson.name as string,
      engine: input.engine || "ethers-v5-injected",
      modalType,
      selectedFns: selected,
      scriptJs: packet.scriptJs,
      htmlDoc: packet.htmlDoc,
      configJson: { ...packet.configJson, wagmiModule: packet.wagmiModule },
    })
    .returning();

  // The standalone HTML packet references the script by URL, but that URL
  // depends on the build's own id — which only exists after insert. Patch it
  // in now so the packet a client actually embeds points at a live,
  // servable endpoint instead of a relative path that only works if both
  // files happen to sit in the same folder.
  const scriptUrl = `${input.origin}/api/builds/${inserted.id}/script.js`;
  const [build] = await db
    .update(builds)
    .set({ htmlDoc: inserted.htmlDoc.replace("__NEXUS_SCRIPT_URL__", scriptUrl) })
    .where(eq(builds.id, inserted.id))
    .returning();

  await logActivity({
    kind: "build",
    title: `Compiled ${build.name}`,
    detail: `${build.engine} · ${build.modalType} · ${selected.join(", ")}`,
    refType: "build",
    refId: build.id,
  });

  return { ok: true, build, scriptUrl, packet, functions: parsed };
}
