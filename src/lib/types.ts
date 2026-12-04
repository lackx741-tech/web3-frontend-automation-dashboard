import type { InlineButton } from "@/db/schema";

export type AbiInput = {
  name?: string;
  type: string;
  internalType?: string;
  indexed?: boolean;
  components?: AbiInput[];
};

export type AbiItem = {
  type: string;
  name?: string;
  stateMutability?: string;
  anonymous?: boolean;
  inputs?: AbiInput[];
  outputs?: AbiInput[];
};

export type ParsedFunction = {
  name: string;
  signature: string;
  stateMutability: string;
  kind: "read" | "write" | "payable";
  inputs: AbiInput[];
  outputs: AbiInput[];
  suggestedModal: string;
  suggestedEngine: string;
};

export type ModalConfig = {
  title: string;
  subtitle: string;
  confirmLabel: string;
  cancelLabel: string;
  showSimulation: boolean;
  showGas: boolean;
  riskCopy: string;
};

export type GenerateInput = {
  name: string;
  contractName: string;
  address: string;
  chainId: number;
  chainName: string;
  abi: AbiItem[];
  selectedFns: string[];
  engine: string;
  modalType: string;
  modal: ModalConfig;
  backendUrl: string;
  rpcUrl?: string;
  projectId?: number | null;
  contractId?: number | null;
};

export type GeneratedPacket = {
  scriptJs: string;
  htmlDoc: string;
  wagmiModule: string;
  configJson: Record<string, unknown>;
};

export type AssistantTurn = {
  content: string;
  buttons: InlineButton[];
};

export type AddressHit = {
  address: string;
  count: number;
};
