import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  builds,
  cloneJobs,
  conversations,
  messages,
  projects,
  reviewPackages,
  type InlineButton,
} from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { applyAddressMap, fetchClientHtml, injectRuntime, sampleClientHtml, summarizePatch } from "@/lib/clone";

export function welcomeButtons(): InlineButton[] {
  return [
    { id: "status", label: "Desk status", action: "status" },
    { id: "open-studio", label: "Open TX studio", action: "hint_studio" },
    { id: "clone", label: "Clone frontend", action: "prompt_clone" },
    { id: "latest-build", label: "Latest compiled script", action: "latest_build" },
    { id: "package-zip", label: "Package ZIP home", action: "package_zip" },
    { id: "review-queue", label: "Review queue", action: "review_queue" },
  ];
}

export function interpretMessage(text: string) {
  const value = text.toLowerCase();
  if (/(clone|capture|scrape|mirror)/.test(value)) return "prompt_clone";
  if (/(zip|packet|package)/.test(value)) return "package_zip";
  if (/(review|diff)/.test(value)) return "review_queue";
  if (/(redeploy|ship|send back)/.test(value)) return "prompt_redeploy";
  if (/(script|abi|compile|studio|modal|engine)/.test(value)) return "hint_studio";
  if (/(build|compiled)/.test(value)) return "latest_build";
  if (/(status|what.?s on|queue)/.test(value)) return "status";
  if (/(permit2|eip-?712|multicall|paymaster|session|wagmi|rainbow)/.test(value)) {
    return "explain_primitive";
  }
  return "general";
}

export async function runAssistantAction(
  action: string,
  payload: Record<string, string | number | boolean | null> = {},
  rawMessage = "",
) {
  switch (action) {
    case "status":
      return statusTurn();
    case "hint_studio":
      return {
        content:
          "Studio path: paste ABI → pick engine (ethers 5, Wagmi V2, Rainbow, AA session, paymaster, Permit2, Multicall) → pick modal procedure → compile script.js. The HTML packet runs at runtime and posts receipts to /api/runtime/log.",
        buttons: [
          { id: "latest-build", label: "Show latest build", action: "latest_build" },
          { id: "clone", label: "Clone a client site next", action: "prompt_clone" },
          { id: "status", label: "Desk status", action: "status" },
        ],
      };
    case "latest_build":
      return latestBuildTurn();
    case "prompt_clone":
      return {
        content:
          "Clone is capture-only. Paste a client URL in the Clone desk, or send `clone sample` and I will load the Helios demo frontend. I will not deploy. After the patch we ZIP home for your review.",
        buttons: [
          { id: "clone-sample", label: "Clone sample frontend", action: "clone_sample" },
          { id: "open-clones", label: "Open clone desk", action: "hint_clone_desk" },
          { id: "package-zip", label: "Package existing clone", action: "package_zip" },
        ],
      };
    case "hint_clone_desk":
      return {
        content:
          "Use /clones to paste URL or HTML, map old → new contract addresses, optionally inject the latest compiled script, then send the ZIP home.",
        buttons: [
          { id: "clone-sample", label: "Run sample clone now", action: "clone_sample" },
          { id: "review-queue", label: "Review queue", action: "review_queue" },
        ],
      };
    case "clone_sample":
      return cloneSampleTurn();
    case "package_zip":
      return packageZipTurn(typeof payload.cloneJobId === "number" ? payload.cloneJobId : undefined);
    case "review_queue":
      return reviewQueueTurn();
    case "prompt_redeploy":
      return {
        content:
          "Redeploy is gated. Open a reviewed ZIP, confirm the address map and script, then queue a packet. I still will not push live — I only assemble the send-back for the client.",
        buttons: [
          { id: "review-queue", label: "Open review queue", action: "review_queue" },
          { id: "status", label: "Desk status", action: "status" },
        ],
      };
    case "explain_primitive":
      return {
        content: explainPrimitive(rawMessage),
        buttons: [
          { id: "open-studio", label: "Compile with this primitive", action: "hint_studio" },
          { id: "latest-build", label: "Latest script", action: "latest_build" },
        ],
      };
    case "general":
    default:
      return {
        content:
          "I am the technical assistant for this desk. I compile transaction frontends from ABI, clone authorized client sites, swap contract addresses, inject the runtime script, and send a ZIP home. I do not deploy. Tell me to clone, compile, package, or review — or tap a button.",
        buttons: welcomeButtons(),
      };
  }
}

async function statusTurn() {
  const [buildCount] = await db.select().from(builds);
  const allBuilds = await db.select().from(builds);
  const allClones = await db.select().from(cloneJobs);
  const allReviews = await db.select().from(reviewPackages);
  const awaiting = allReviews.filter((item) => item.status === "awaiting").length;
  void buildCount;

  return {
    content: `Desk snapshot\n• compiled scripts: ${allBuilds.length}\n• clone jobs: ${allClones.length}\n• review packets: ${allReviews.length} (${awaiting} awaiting you)\n\nThree steps stay the same: compile the engine, let me patch the client frontend, then you review the ZIP before anything goes back.`,
    buttons: [
      { id: "latest-build", label: "Latest script", action: "latest_build" },
      { id: "clone", label: "Clone frontend", action: "prompt_clone" },
      { id: "review-queue", label: "Review queue", action: "review_queue" },
    ],
  };
}

async function latestBuildTurn() {
  const [build] = await db.select().from(builds).orderBy(desc(builds.createdAt)).limit(1);
  if (!build) {
    return {
      content: "No compiled script yet. Open Studio, paste an ABI, choose engine + modal, and compile.",
      buttons: [{ id: "open-studio", label: "How the studio works", action: "hint_studio" }],
    };
  }

  return {
    content: `Latest packet: ${build.name}\nEngine ${build.engine} · modal ${build.modalType}\nFunctions: ${build.selectedFns.join(", ") || "none"}\n\nThis script.js is what I inject into cloned client HTML. It still will not deploy — it only runs the modal procedures at runtime.`,
    buttons: [
      { id: "clone", label: "Clone and inject this", action: "prompt_clone" },
      { id: "package-zip", label: "Package ZIP", action: "package_zip" },
      { id: "status", label: "Desk status", action: "status" },
    ],
  };
}

async function cloneSampleTurn() {
  const [project] = await db.select().from(projects).limit(1);
  const [build] = await db.select().from(builds).orderBy(desc(builds.createdAt)).limit(1);
  const sourceHtml = sampleClientHtml();
  const addressMap = {
    "0x1111111111111111111111111111111111111111": "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "0x2222222222222222222222222222222222222222": "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  };
  let patchedHtml = applyAddressMap(sourceHtml, addressMap);
  if (build) {
    patchedHtml = injectRuntime(patchedHtml, { scriptInline: build.scriptJs });
  }

  const [job] = await db
    .insert(cloneJobs)
    .values({
      projectId: project?.id ?? null,
      clientId: project?.clientId ?? null,
      sourceUrl: "sample://helios-stake",
      sourceHtml,
      patchedHtml,
      addressMap,
      injectedBuildId: build?.id ?? null,
      status: "patched",
      notes: "Sample clone created by the technical assistant.",
    })
    .returning();

  await logActivity({
    kind: "clone",
    title: "Assistant cloned sample frontend",
    detail: "Helios demo captured and remapped. No deploy.",
    refType: "clone",
    refId: job.id,
  });

  const summary = summarizePatch(sourceHtml, patchedHtml, addressMap);

  return {
    content: `Sample frontend cloned as job #${job.id}. ${summary.replacements.length} address remaps. ${build ? `Injected build #${build.id}.` : "No script injected — compile one in Studio first."}\nI will not deploy this. Package a ZIP so you can review at home.`,
    buttons: [
      { id: "package-zip", label: `ZIP job #${job.id}`, action: "package_zip", payload: { cloneJobId: job.id } },
      { id: "review-queue", label: "Review queue", action: "review_queue" },
    ],
  };
}

async function packageZipTurn(cloneJobId?: number) {
  const job = cloneJobId
    ? (await db.select().from(cloneJobs).where(eq(cloneJobs.id, cloneJobId)))[0]
    : (await db.select().from(cloneJobs).orderBy(desc(cloneJobs.createdAt)).limit(1))[0];

  if (!job) {
    return {
      content: "No clone job to package. Capture a frontend first.",
      buttons: [
        { id: "clone-sample", label: "Clone sample frontend", action: "clone_sample" },
        { id: "clone", label: "How cloning works", action: "prompt_clone" },
      ],
    };
  }

  const [existing] = await db
    .select()
    .from(reviewPackages)
    .where(eq(reviewPackages.cloneJobId, job.id))
    .limit(1);

  const packet =
    existing ??
    (
      await db
        .insert(reviewPackages)
        .values({
          cloneJobId: job.id,
          buildId: job.injectedBuildId,
          projectId: job.projectId,
          title: `Review packet · clone #${job.id}`,
          summary:
            "Patched client frontend with remapped contract addresses. ZIP comes home for operator review. No live deploy.",
          status: "awaiting",
        })
        .returning()
    )[0];

  await db.update(cloneJobs).set({ status: "packaged" }).where(eq(cloneJobs.id, job.id));
  await logActivity({
    kind: "review",
    title: `ZIP packaged for clone #${job.id}`,
    detail: packet.title,
    refType: "review",
    refId: packet.id,
  });

  return {
    content: `ZIP review packet #${packet.id} is ready. Download it from Reviews, read original vs patched, then mark reviewed. Only after that do we queue a send-back packet for the client.`,
    buttons: [
      { id: "review-queue", label: "Open review queue", action: "review_queue" },
      { id: "status", label: "Desk status", action: "status" },
    ],
  };
}

async function reviewQueueTurn() {
  const rows = await db.select().from(reviewPackages).orderBy(desc(reviewPackages.createdAt)).limit(5);
  if (!rows.length) {
    return {
      content: "Review queue is empty. Clone a frontend and package a ZIP first.",
      buttons: [
        { id: "clone", label: "Clone frontend", action: "prompt_clone" },
        { id: "package-zip", label: "Package ZIP", action: "package_zip" },
      ],
    };
  }

  const lines = rows.map((row) => `#${row.id} ${row.title} · ${row.status}`).join("\n");
  return {
    content: `Latest review packets\n${lines}\n\nOpen /reviews to read the diff, download the ZIP, mark reviewed, then queue the redeploy packet.`,
    buttons: [
      { id: "prompt-redeploy", label: "How redeploy is gated", action: "prompt_redeploy" },
      { id: "status", label: "Desk status", action: "status" },
    ],
  };
}

function explainPrimitive(text: string) {
  const value = text.toLowerCase();
  if (value.includes("permit2")) {
    return "Permit2 pack: the modal collects an allowance-transfer signature (token, spender, amount, expiration, nonce) then performs the write. No infinite approve. Pair it with staking or swap desks.";
  }
  if (value.includes("712")) {
    return "EIP-712 pack: domain separator, types, and message are rendered in the modal before signTypedData. Used for swap intents, session grants, and Permit2.";
  }
  if (value.includes("multicall")) {
    return "Multicall orchestrator: selected calls are encoded and sent through aggregate3. Useful for post-presale setup sequences without a dozen popups.";
  }
  if (value.includes("paymaster") || value.includes("gasless")) {
    return "Gasless path: the user signs the intent, the paymaster pays. The modal states the sponsorship policy in plain language.";
  }
  if (value.includes("session") || value.includes("aa")) {
    return "AA session modules: first modal grants a scoped session (selectors, caps, expiry). Later stake/claim calls use the session instead of unlocking every time.";
  }
  if (value.includes("wagmi") || value.includes("rainbow")) {
    return "Wagmi V2 + Rainbow: Studio still emits ethers 5 script.js for existing HTML, plus a wagmi-module.ts for a React rebuild. Rainbow is the wallet modal layer.";
  }
  return "Those primitives all live in Studio. Pick the engine and the modal procedure, then compile. I only inject the resulting script into cloned frontends.";
}

export async function ensureConversation(conversationId?: number) {
  if (conversationId) {
    const [existing] = await db.select().from(conversations).where(eq(conversations.id, conversationId));
    if (existing) return existing;
  }

  const [created] = await db
    .insert(conversations)
    .values({ title: "Technical assistant" })
    .returning();

  await db.insert(messages).values({
    conversationId: created.id,
    role: "assistant",
    content:
      "Technical assistant online. I connect to the execution dashboard via API. I can compile guidance, clone an authorized client frontend, remap contracts, inject script.js, and send a ZIP home. I will not deploy.",
    buttons: welcomeButtons(),
  });

  return created;
}

export async function fetchClientOrThrow(url: string) {
  return fetchClientHtml(url);
}
