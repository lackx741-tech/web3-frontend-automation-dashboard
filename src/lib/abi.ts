import { modalById } from "@/lib/catalog";
import type { AbiItem, ParsedFunction } from "@/lib/types";

export function parseAbi(raw: string): AbiItem[] {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("ABI is empty.");
  }

  let parsed: unknown = JSON.parse(trimmed);
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    const record = parsed as Record<string, unknown>;
    if (Array.isArray(record.abi)) {
      parsed = record.abi;
    } else if (Array.isArray(record.output) || Array.isArray(record.abi)) {
      parsed = (record.output as unknown[]) ?? record.abi;
    }
  }

  if (!Array.isArray(parsed)) {
    throw new Error("ABI must be a JSON array or an artifact with an abi field.");
  }

  return parsed.filter((item): item is AbiItem => {
    return Boolean(item && typeof item === "object" && "type" in item);
  });
}

export function formatInput(input: { name?: string; type: string }, index: number) {
  return `${input.name || `arg${index}`}:${input.type}`;
}

export function functionSignature(item: AbiItem) {
  const name = item.name || "unknown";
  const args = (item.inputs ?? []).map((input) => input.type).join(",");
  return `${name}(${args})`;
}

export function suggestModal(name: string): string {
  const key = name.toLowerCase();
  if (/(stake|unstake|withdraw|claim|harvest|compound|deposit)/.test(key)) {
    return "staking-desk";
  }
  if (/(swap|fill|settle|executeorder|atomic)/.test(key)) {
    return "atomic-swap";
  }
  if (/(permit2|permit)/.test(key)) {
    return "permit2-allowance";
  }
  if (/(multicall|aggregate|batch)/.test(key)) {
    return "multicall-batch";
  }
  if (/(session|enablemodule|install)/.test(key)) {
    return "session-module";
  }
  if (/(userop|sponsor|paymaster)/.test(key)) {
    return "gasless-paymaster";
  }
  if (/(sign|typed|intent)/.test(key)) {
    return "eip712-sign";
  }
  return "confirm-write";
}

export function suggestEngine(modalType: string): string {
  if (modalType === "permit2-allowance") return "permit2-intent";
  if (modalType === "multicall-batch") return "multicall3-batch";
  if (modalType === "gasless-paymaster") return "paymaster-gasless";
  if (modalType === "session-module") return "aa-session-module";
  if (modalType === "atomic-swap" || modalType === "eip712-sign") return "wagmi-v2-runtime";
  return "ethers-v5-injected";
}

export function classifyAbi(abi: AbiItem[]): ParsedFunction[] {
  return abi
    .filter((item) => item.type === "function" && item.name)
    .map((item) => {
      const stateMutability = item.stateMutability || "nonpayable";
      const kind: ParsedFunction["kind"] =
        stateMutability === "view" || stateMutability === "pure"
          ? "read"
          : stateMutability === "payable"
            ? "payable"
            : "write";
      const modal = suggestModal(item.name || "");
      return {
        name: item.name || "unknown",
        signature: functionSignature(item),
        stateMutability,
        kind,
        inputs: item.inputs ?? [],
        outputs: item.outputs ?? [],
        suggestedModal: modal,
        suggestedEngine: suggestEngine(modal),
      };
    });
}

export function defaultModalCopy(modalType: string, contractName: string) {
  const modal = modalById(modalType);
  return {
    title: modal.name,
    subtitle: `${contractName} · ${modal.summary}`,
    confirmLabel: modalType === "eip712-sign" ? "Sign typed data" : "Confirm transaction",
    cancelLabel: "Close",
    showSimulation: true,
    showGas: true,
    riskCopy:
      "Review the decoded call, network, and spender before you sign. This packet does not deploy contracts and does not hide approvals.",
  };
}

export const SAMPLE_STAKING_ABI: AbiItem[] = [
  {
    type: "function",
    name: "stake",
    stateMutability: "nonpayable",
    inputs: [{ name: "amount", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "unstake",
    stateMutability: "nonpayable",
    inputs: [{ name: "amount", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "claimRewards",
    stateMutability: "nonpayable",
    inputs: [],
    outputs: [],
  },
  {
    type: "function",
    name: "stakedOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "amount", type: "uint256" }],
  },
  {
    type: "function",
    name: "earned",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "amount", type: "uint256" }],
  },
  {
    type: "function",
    name: "permitStake",
    stateMutability: "nonpayable",
    inputs: [
      { name: "owner", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "deadline", type: "uint256" },
      { name: "v", type: "uint8" },
      { name: "r", type: "bytes32" },
      { name: "s", type: "bytes32" },
    ],
    outputs: [],
  },
];

export const SAMPLE_SWAP_ABI: AbiItem[] = [
  {
    type: "function",
    name: "executeAtomicSwap",
    stateMutability: "nonpayable",
    inputs: [
      { name: "maker", type: "address" },
      { name: "tokenIn", type: "address" },
      { name: "tokenOut", type: "address" },
      { name: "amountIn", type: "uint256" },
      { name: "amountOut", type: "uint256" },
      { name: "expiry", type: "uint256" },
      { name: "signature", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "hashOrder",
    stateMutability: "view",
    inputs: [
      { name: "maker", type: "address" },
      { name: "tokenIn", type: "address" },
      { name: "tokenOut", type: "address" },
      { name: "amountIn", type: "uint256" },
      { name: "amountOut", type: "uint256" },
      { name: "expiry", type: "uint256" },
    ],
    outputs: [{ name: "digest", type: "bytes32" }],
  },
  {
    type: "function",
    name: "multicall",
    stateMutability: "nonpayable",
    inputs: [{ name: "data", type: "bytes[]" }],
    outputs: [{ name: "results", type: "bytes[]" }],
  },
];

// Bounded so a 64-hex tx hash or a longer hex blob never partial-matches:
// the 40 hex chars must not be adjacent to other word characters.
export const EVM_ADDRESS_RE = /(?<![0-9a-zA-Z])0x[a-fA-F0-9]{40}(?![0-9a-zA-Z])/g;
export const EVM_ADDRESS_STRICT = /^0x[a-fA-F0-9]{40}$/;

export function isEvmAddress(value: string) {
  return EVM_ADDRESS_STRICT.test(value.trim());
}

export function detectAddresses(html: string) {
  const matches = html.match(EVM_ADDRESS_RE) ?? [];
  const counts = new Map<string, number>();
  for (const match of matches) {
    const key = match.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([address, count]) => ({ address, count }))
    .sort((a, b) => b.count - a.count);
}
