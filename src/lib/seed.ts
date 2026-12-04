import { db } from "@/db";
import {
  activityLogs,
  builds,
  clients,
  cloneJobs,
  contracts,
  conversations,
  messages,
  profiles,
  projects,
  reviewPackages,
  skills,
} from "@/db/schema";
import { SAMPLE_STAKING_ABI, SAMPLE_SWAP_ABI } from "@/lib/abi";
import { SKILL_SEED } from "@/lib/catalog";
import { applyAddressMap, injectRuntime, sampleClientHtml } from "@/lib/clone";
import { compilePacket } from "@/lib/generator";

let seeded = false;

export async function ensureSeed() {
  if (seeded) return;
  const existing = await db.select().from(profiles).limit(1);
  if (existing.length) {
    seeded = true;
    return;
  }

  await db.insert(profiles).values({
    name: "Julian Crowe",
    title: "Presales · DeFi · Web3 frontend architect",
    tagline: "I compile transaction frontends so I stop hand-wiring the same staking and migration desk.",
    bio: "I work after the sale is already won. Clients come out of presale needing a staking desk, an atomic swap, or a full smart-contract frontend rebuilt from the first modal to the last claim. Intent is confirmed. Security review is the job, not the debate. The pain was doing every ABI-to-modal by hand — ethers 5, Wagmi V2, Rainbow, Permit2, EIP-712, Multicall, paymasters, session modules — so this desk compiles the boiler, clones the client site, and sends a ZIP home before anything is redeployed.",
    location: "Remote · UTC",
    email: "desk@nexusforge.dev",
    availability: "Taking migration and staking desks",
    yearsExperience: 8,
    specialties: [
      "Presale → live frontend",
      "Staking beginning to ending",
      "Atomic swap execution",
      "EIP-712 / Permit2 / Multicall",
      "Gasless + paymaster",
      "Wagmi V2 · Rainbow · AA sessions",
    ],
    principles: [
      "Client intent is already confirmed — this desk is execution, not persuasion.",
      "Compile once. Drop script.js. Stop rewriting the same modal.",
      "Clone and patch. Never silent-deploy. ZIP comes home first.",
      "Every write is a procedure: simulate, sign, receipt.",
    ],
  });

  await db.insert(skills).values(SKILL_SEED);

  const insertedClients = await db
    .insert(clients)
    .values([
      {
        name: "Helios Protocol",
        sector: "Liquid staking",
        stage: "post-presale",
        intentStatus: "confirmed",
        website: "https://helios.example",
        notes: "Needs staking desk + reward claim after TGE. Existing marketing site stays.",
      },
      {
        name: "Meridian Swap",
        sector: "OTC atomic swap",
        stage: "live",
        intentStatus: "confirmed",
        website: "https://meridian.example",
        notes: "EIP-712 orders, Permit2 allowances, fill execution.",
      },
      {
        name: "Northgate LBP",
        sector: "Presale migration",
        stage: "presale",
        intentStatus: "confirmed",
        website: "https://northgate.example",
        notes: "After raise: swap sale contract addresses and attach a new vault frontend.",
      },
    ])
    .returning();

  const helios = insertedClients[0];
  const meridian = insertedClients[1];
  const northgate = insertedClients[2];

  const insertedProjects = await db
    .insert(projects)
    .values([
      {
        clientId: helios.id,
        name: "Helios staking desk",
        kind: "staking",
        status: "compile",
        chain: "Ethereum",
        sourceUrl: "sample://helios-stake",
        notes: "Stake / unstake / claim + permitStake.",
      },
      {
        clientId: meridian.id,
        name: "Meridian atomic fill",
        kind: "swap",
        status: "review",
        chain: "Arbitrum",
        notes: "executeAtomicSwap with typed-data intent.",
      },
      {
        clientId: northgate.id,
        name: "Northgate frontend remap",
        kind: "presale-migrate",
        status: "clone",
        chain: "BNB Chain",
        notes: "Keep the sale site. Remap vault + token. Inject compiled script.",
      },
    ])
    .returning();

  const stakingProject = insertedProjects[0];
  const swapProject = insertedProjects[1];

  const insertedContracts = await db
    .insert(contracts)
    .values([
      {
        projectId: stakingProject.id,
        name: "HeliosStaking",
        address: "0xA11CE0000000000000000000000000000000A11C",
        chainId: 1,
        chainName: "Ethereum",
        abiJson: JSON.stringify(SAMPLE_STAKING_ABI, null, 2),
      },
      {
        projectId: swapProject.id,
        name: "MeridianSwap",
        address: "0x5AAB0000000000000000000000000000000000FF",
        chainId: 42161,
        chainName: "Arbitrum One",
        abiJson: JSON.stringify(SAMPLE_SWAP_ABI, null, 2),
      },
    ])
    .returning();

  const stakingContract = insertedContracts[0];
  const packet = compilePacket({
    name: "Helios staking desk",
    contractName: stakingContract.name,
    address: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    chainId: 1,
    chainName: "Ethereum",
    abi: SAMPLE_STAKING_ABI,
    selectedFns: ["stake", "unstake", "claimRewards", "permitStake"],
    engine: "ethers-v5-injected",
    modalType: "staking-desk",
    modal: {
      title: "Stake HELI",
      subtitle: "HeliosStaking · beginning to ending",
      confirmLabel: "Confirm stake",
      cancelLabel: "Close",
      showSimulation: true,
      showGas: true,
      riskCopy: "Review amount and spender. Permit2 path is available via permitStake. This packet does not deploy.",
    },
    backendUrl: "",
  });

  const [build] = await db
    .insert(builds)
    .values({
      projectId: stakingProject.id,
      contractId: stakingContract.id,
      name: packet.configJson.name as string,
      engine: "ethers-v5-injected",
      modalType: "staking-desk",
      selectedFns: ["stake", "unstake", "claimRewards", "permitStake"],
      scriptJs: packet.scriptJs,
      htmlDoc: packet.htmlDoc,
      configJson: { ...packet.configJson, wagmiModule: packet.wagmiModule },
    })
    .returning();

  const sourceHtml = sampleClientHtml();
  const addressMap = {
    "0x1111111111111111111111111111111111111111": "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "0x2222222222222222222222222222222222222222": "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  };
  const patchedHtml = injectRuntime(applyAddressMap(sourceHtml, addressMap), {
    scriptInline: build.scriptJs,
  });

  const [clone] = await db
    .insert(cloneJobs)
    .values({
      projectId: stakingProject.id,
      clientId: helios.id,
      sourceUrl: "sample://helios-stake",
      sourceHtml,
      patchedHtml,
      addressMap,
      injectedBuildId: build.id,
      status: "packaged",
      notes: "Seed clone of the Helios marketing stake page.",
    })
    .returning();

  await db.insert(reviewPackages).values({
    cloneJobId: clone.id,
    buildId: build.id,
    projectId: stakingProject.id,
    title: "Helios stake remap · review ZIP",
    summary: "Addresses remapped and staking desk script injected. Awaiting operator read-through.",
    status: "awaiting",
  });

  const [conversation] = await db.insert(conversations).values({ title: "Technical assistant" }).returning();
  await db.insert(messages).values({
    conversationId: conversation.id,
    role: "assistant",
    content:
      "Technical assistant online. Three steps: compile the universal transaction script, clone and patch the client frontend, then ZIP home for your review. I will not deploy.",
    buttons: [
      { id: "status", label: "Desk status", action: "status" },
      { id: "clone", label: "Clone frontend", action: "prompt_clone" },
      { id: "latest-build", label: "Latest compiled script", action: "latest_build" },
      { id: "package-zip", label: "Package ZIP home", action: "package_zip" },
    ],
  });

  await db.insert(activityLogs).values([
    {
      kind: "seed",
      title: "Desk initialized",
      detail: "Profile, skills, sample clients, and a compiled staking packet are ready.",
    },
    {
      kind: "build",
      title: "Compiled Helios staking desk",
      detail: "ethers v5 · staking modal · stake/unstake/claim/permitStake",
      refType: "build",
      refId: build.id,
    },
    {
      kind: "review",
      title: "Helios ZIP awaiting review",
      detail: "Clone remapped and packaged. No deploy.",
      refType: "clone",
      refId: clone.id,
    },
  ]);

  seeded = true;
}
