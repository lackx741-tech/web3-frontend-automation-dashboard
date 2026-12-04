export type EngineDef = {
  id: string;
  name: string;
  stack: string;
  summary: string;
  runtime: string;
};

export type ModalDef = {
  id: string;
  name: string;
  summary: string;
  procedures: string[];
};

export const ENGINES: EngineDef[] = [
  {
    id: "ethers-v5-injected",
    name: "Ethers 5 Injected",
    stack: "ethers@5 · window.ethereum",
    summary: "Drop-in script for existing client HTML. Connects injected wallets and sends writes through Contract + signer.",
    runtime: "cdn-ethers-5",
  },
  {
    id: "wagmi-v2-runtime",
    name: "Wagmi V2 Runtime",
    stack: "wagmi@2 · viem · script bridge",
    summary: "Generates a Wagmi V2 module plus a browser bridge so the same modal pack can live in Next or a static page.",
    runtime: "wagmi-v2 + ethers-5 fallback",
  },
  {
    id: "rainbow-connect",
    name: "Rainbow Kit Desk",
    stack: "RainbowKit · wagmi@2",
    summary: "Wallet modal + connector map for client sites that already expect Rainbow, with the same transaction procedures.",
    runtime: "rainbow + ethers-5 fallback",
  },
  {
    id: "aa-session-module",
    name: "Account Abstraction · Session",
    stack: "ERC-4337 · session key module",
    summary: "Session module envelope: operator reviews scoped session policies before the client signs a session grant.",
    runtime: "aa-session + ethers-5",
  },
  {
    id: "paymaster-gasless",
    name: "Gasless · Paymaster Pays",
    stack: "paymaster · UserOperation",
    summary: "Gasless write path. Paymaster sponsorship is declared in the modal; the packet never hides who pays.",
    runtime: "paymaster + ethers-5",
  },
  {
    id: "permit2-intent",
    name: "Permit2 Intent Engine",
    stack: "Permit2 · EIP-712 · allowance transfer",
    summary: "Compiles allowance-transfer signatures and the following write into one modal procedure.",
    runtime: "permit2 + ethers-5",
  },
  {
    id: "multicall3-batch",
    name: "Multicall3 Batch",
    stack: "Multicall3 · aggregate3",
    summary: "Batches selected writes/reads through Multicall3 with per-call allowFailure flags in the modal.",
    runtime: "multicall3 + ethers-5",
  },
];

export const MODALS: ModalDef[] = [
  {
    id: "confirm-write",
    name: "Confirm Write",
    summary: "Standard function confirm. Inputs, decoded preview, gas strip, single signature.",
    procedures: ["collect inputs", "simulate call", "confirm modal", "send tx", "receipt"],
  },
  {
    id: "staking-desk",
    name: "Staking Desk",
    summary: "Stake / unstake / claim with amount presets, lock preview, and reward readout.",
    procedures: ["load position", "amount + lock", "confirm stake modal", "write", "refresh position"],
  },
  {
    id: "atomic-swap",
    name: "Atomic Swap Execution",
    summary: "Swap intent with EIP-712 order, expiry, and fill. Always two-sided preview before sign.",
    procedures: ["build order", "typed data", "sign intent", "execute fill", "settlement"],
  },
  {
    id: "eip712-sign",
    name: "EIP-712 Typed Data",
    summary: "Domain separator + typed payload review. Signature first, optional follow-up write.",
    procedures: ["build domain", "render types", "signTypedData", "optional relay"],
  },
  {
    id: "permit2-allowance",
    name: "Permit2 Allowance",
    summary: "Permit2 signature then transferFrom. Shows spender, amount, expiration, nonce.",
    procedures: ["allowance check", "permit2 sign", "intent approval", "write"],
  },
  {
    id: "multicall-batch",
    name: "Multicall Batch",
    summary: "Checkbox the calls, preview the batch, one confirmation for the aggregate.",
    procedures: ["select calls", "encode batch", "confirm", "aggregate3"],
  },
  {
    id: "gasless-paymaster",
    name: "Gasless · Paymaster",
    summary: "User signs intent. Paymaster pays gas. Modal states sponsorship policy in plain language.",
    procedures: ["build userOp", "sponsor quote", "sign", "bundler send"],
  },
  {
    id: "session-module",
    name: "Session Module Grant",
    summary: "Scoped session: allowed selectors, spend caps, expiry. Review before enabling the module.",
    procedures: ["policy form", "scope review", "sign session", "enable module"],
  },
];

export const PRIMITIVES = [
  { id: "eip-712", name: "EIP-712", note: "Typed data domains for intents, permits, and swap orders." },
  { id: "permit2", name: "Permit2", note: "Signature-based allowance transfer without infinite approvals." },
  { id: "multicall", name: "Multicall", note: "Batch reads and writes through a single aggregate." },
  { id: "intent-approval", name: "Intent Approval", note: "Client signs what they mean. Execution follows the signed intent." },
  { id: "gasless", name: "Gasless", note: "UserOperation path where a paymaster covers gas." },
  { id: "paymaster", name: "Paymaster", note: "Sponsorship policy is visible in the modal, never implied." },
  { id: "aa", name: "Account Abstraction", note: "Smart accounts, bundlers, and session modules." },
  { id: "session", name: "Session Modules", note: "Time-boxed, selector-scoped keys for repeat flows." },
  { id: "wagmi-v2", name: "Wagmi V2", note: "Connector and config generation for modern React dapps." },
  { id: "rainbow", name: "Rainbow Kit", note: "Wallet modal layer over Wagmi connectors." },
  { id: "ethers-5", name: "Ethers 5", note: "Runtime used in drop-in script.js for existing HTML sites." },
];

export const SKILL_SEED = [
  {
    slug: "universal-tx-builder",
    name: "Universal TX → Frontend",
    category: "pipeline",
    summary: "ABI in. Engine + modal selected. Script.js and HTML compiled as a reusable boiler.",
    description:
      "The desk that replaces hand-wired staking, swap, and migration frontends. Paste an ABI, choose the dynamic transaction engine and modal procedure, then compile a runtime script that talks back to this backend.",
    primitives: ["ethers-5", "wagmi-v2", "modals", "abi"],
    status: "core",
    href: "/studio",
    sortOrder: 1,
  },
  {
    slug: "modal-compiler",
    name: "Modal Compiler",
    category: "modal",
    summary: "Confirm, staking, swap, EIP-712, Permit2, multicall, gasless, session — each with its own procedure.",
    description:
      "Every write is a procedure, not a naked send. The compiler stamps titles, risk copy, simulation, and signature steps into the packet so client HTML does not invent its own confirm UX.",
    primitives: ["modals", "eip-712", "permit2"],
    status: "core",
    href: "/studio",
    sortOrder: 2,
  },
  {
    slug: "technical-assistant",
    name: "Technical Assistant",
    category: "pipeline",
    summary: "Inline-button bot wired to the studio, clone jobs, ZIP review, and redeploy packets.",
    description:
      "A desk-side operator bot. It does not deploy. It clones, patches contract addresses, injects the compiled script, and ships a ZIP home for review.",
    primitives: ["api", "inline-buttons", "review-gate"],
    status: "core",
    href: "/assistant",
    sortOrder: 3,
  },
  {
    slug: "clone-and-swap",
    name: "Clone + Contract Swap",
    category: "pipeline",
    summary: "Capture a client frontend, remap addresses, inject the new engine. No live deploy.",
    description:
      "Post-presale work is mostly the same motion: keep the site the client already has, point it at the new contract, and attach a trustworthy transaction modal. Capture, map, patch, package.",
    primitives: ["html-capture", "address-map", "script-inject"],
    status: "core",
    href: "/clones",
    sortOrder: 4,
  },
  {
    slug: "zip-review-gate",
    name: "ZIP Review Gate",
    category: "pipeline",
    summary: "Every update comes home as a ZIP. You read the diff. Then you queue a redeploy packet.",
    description:
      "The assistant never pushes to production. Review packages include original HTML, patched HTML, script.js, address map, and a review note. You sign off. Only then does a redeploy packet get assembled for the client.",
    primitives: ["zip", "diff", "review"],
    status: "core",
    href: "/reviews",
    sortOrder: 5,
  },
  {
    slug: "eip712-intent",
    name: "EIP-712 Intent Pack",
    category: "primitive",
    summary: "Typed data domains for approvals, swaps, and session grants.",
    description:
      "Intent is already confirmed with the client. This skill only compiles the typed-data review so the wallet shows the same story the modal does.",
    primitives: ["eip-712", "intent-approval"],
    status: "ready",
    href: "/library",
    sortOrder: 6,
  },
  {
    slug: "permit2-pack",
    name: "Permit2 Pack",
    category: "primitive",
    summary: "Allowance-transfer signatures instead of infinite approve loops.",
    description:
      "Compiles Permit2 witness + expiration + nonce into the modal. Pairs with staking and swap desks.",
    primitives: ["permit2", "eip-712"],
    status: "ready",
    href: "/library",
    sortOrder: 7,
  },
  {
    slug: "multicall-orchestrator",
    name: "Multicall Orchestrator",
    category: "engine",
    summary: "Batch the migration writes. One confirm. Per-call failure flags.",
    description:
      "Useful when a post-presale frontend must set oracles, pools, and staking in a controlled sequence without twelve separate popups.",
    primitives: ["multicall"],
    status: "ready",
    href: "/studio",
    sortOrder: 8,
  },
  {
    slug: "gasless-paymaster",
    name: "Gasless · Paymaster",
    category: "engine",
    summary: "User signs. Paymaster pays. Policy is printed in the modal.",
    description:
      "For consumer-facing staking and claim flows where the client sponsors gas. The packet never pretends the user is paying.",
    primitives: ["gasless", "paymaster", "aa"],
    status: "ready",
    href: "/library",
    sortOrder: 9,
  },
  {
    slug: "aa-session",
    name: "AA Session Modules",
    category: "engine",
    summary: "Scoped session keys for repeat stake/claim without unlocking every time.",
    description:
      "Session policy: selectors, spend caps, expiry. The grant is a first-class modal, not a hidden approve.",
    primitives: ["aa", "session"],
    status: "beta",
    href: "/library",
    sortOrder: 10,
  },
  {
    slug: "wagmi-rainbow",
    name: "Wagmi V2 · Rainbow",
    category: "engine",
    summary: "Connector config and Rainbow modal for React rebuilds.",
    description:
      "When the client wants a from-scratch Next dapp rather than a script drop-in, this skill emits the Wagmi V2 module next to the ethers 5 runtime.",
    primitives: ["wagmi-v2", "rainbow"],
    status: "ready",
    href: "/studio",
    sortOrder: 11,
  },
  {
    slug: "staking-composer",
    name: "Staking Flow Composer",
    category: "modal",
    summary: "Stake, unstake, claim — beginning to ending — from the ABI.",
    description:
      "Detects stake/withdraw/claim selectors and compiles the staking desk modal with position refresh after each receipt.",
    primitives: ["staking", "ethers-5"],
    status: "ready",
    href: "/studio",
    sortOrder: 12,
  },
];

export function engineById(id: string) {
  return ENGINES.find((item) => item.id === id) ?? ENGINES[0];
}

export function modalById(id: string) {
  return MODALS.find((item) => item.id === id) ?? MODALS[0];
}
