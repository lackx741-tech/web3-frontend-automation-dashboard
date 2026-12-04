import { buildFromContract } from "@/lib/contract-build";
import { errorJson, json, readJson } from "@/lib/http";
import { ensureSeed } from "@/lib/seed";
import type { ModalConfig } from "@/lib/types";

export const dynamic = "force-dynamic";

type GenerateBody = {
  name?: string;
  contractName?: string;
  address?: string;
  chainId?: number;
  chainName?: string;
  abiJson?: string;
  selectedFns?: string[];
  engine?: string;
  modalType?: string;
  modal?: Partial<ModalConfig>;
  projectId?: number | null;
  contractId?: number | null;
  saveContract?: boolean;
  rpcUrl?: string;
};

export async function POST(request: Request) {
  await ensureSeed();
  const body = await readJson<GenerateBody>(request);

  const result = await buildFromContract({
    contractId: body.contractId,
    abiJson: body.abiJson,
    address: body.address,
    chainId: body.chainId,
    chainName: body.chainName,
    contractName: body.contractName,
    name: body.name,
    selectedFns: body.selectedFns,
    engine: body.engine,
    modalType: body.modalType,
    modal: body.modal,
    projectId: body.projectId,
    saveContract: body.saveContract,
    rpcUrl: body.rpcUrl,
    origin: new URL(request.url).origin,
  });

  if (!result.ok) return errorJson(result.error, result.status);

  return json({
    build: result.build,
    packet: {
      scriptJs: result.packet.scriptJs,
      htmlDoc: result.build.htmlDoc,
      wagmiModule: result.packet.wagmiModule,
      config: result.packet.configJson,
      functions: result.functions,
      scriptUrl: result.scriptUrl,
    },
  });
}
