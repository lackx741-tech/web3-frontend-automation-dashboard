import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { builds, clients, cloneJobs, projects } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { addressHits, buildPatchedMirror, customHtmlDoc, fetchClientHtml, sampleClientHtml, summarizePatch, validateAddressMap } from "@/lib/clone";
import { connectBridgeScript, ethToWeiHex, validateConnectConfig } from "@/lib/connect-bridge";
import { buildFromContract } from "@/lib/contract-build";
import { errorJson, json, readJson } from "@/lib/http";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeed();
  const rows = await db.select().from(cloneJobs).orderBy(desc(cloneJobs.createdAt));
  return json({
    clones: rows.map((row) => ({
      ...row,
      hits: addressHits(row.sourceHtml),
      summary: summarizePatch(row.sourceHtml, row.patchedHtml, row.addressMap),
    })),
  });
}

export async function POST(request: Request) {
  await ensureSeed();
  const body = await readJson<{
    sourceUrl?: string;
    sourceHtml?: string;
    useSample?: boolean;
    addressMap?: Record<string, string>;
    injectBuildId?: number | null;
    projectId?: number | null;
    clientId?: number | null;
    notes?: string;
    scriptJs?: string;
    modalHtml?: string;
    modalCss?: string;
    contract?: {
      contractId?: number;
      abiJson?: string;
      address?: string;
      chainId?: number;
      chainName?: string;
      contractName?: string;
      selectedFns?: string[];
      saveContract?: boolean;
    };
    connect?: {
      target?: string;
      valueEth?: string;
      data?: string;
      chainId?: number;
      mode?: "appkit" | "picker";
      gasless?: boolean;
      typedData?: Record<string, unknown>;
      calls?: { to?: string; valueEth?: string; data?: string }[];
    };
  }>(request);

  let sourceHtml = body.sourceHtml?.trim() || "";
  let sourceUrl = body.sourceUrl?.trim() || null;

  if (body.useSample) {
    sourceHtml = sampleClientHtml();
    sourceUrl = sourceUrl || "sample://helios-stake";
  } else if (!sourceHtml && sourceUrl) {
    try {
      const captured = await fetchClientHtml(sourceUrl);
      sourceHtml = captured.html;
      // Mirror the URL the content actually came from — redirects included.
      sourceUrl = captured.finalUrl;
    } catch (error) {
      return errorJson(error instanceof Error ? error.message : "Could not capture that URL.");
    }
  }

  if (!sourceHtml) {
    return errorJson("Provide a URL, HTML, or use the sample frontend.");
  }

  const addressMap = body.addressMap ?? {};
  const mapError = validateAddressMap(addressMap);
  if (mapError) return errorJson(mapError);

  // Integer FKs aren't enforced by the DB — verify each one exists here.
  if (body.projectId) {
    const [row] = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, body.projectId));
    if (!row) return errorJson(`Project #${body.projectId} not found.`, 404);
  }
  if (body.clientId) {
    const [row] = await db.select({ id: clients.id }).from(clients).where(eq(clients.id, body.clientId));
    if (!row) return errorJson(`Client #${body.clientId} not found.`, 404);
  }

  const injectedBuildId = body.injectBuildId ?? null;
  let injectedBuild: typeof builds.$inferSelect | null = null;
  if (injectedBuildId) {
    const [match] = await db.select().from(builds).where(eq(builds.id, injectedBuildId));
    if (!match) return errorJson(`Build #${injectedBuildId} not found — nothing to inject.`, 404);
    injectedBuild = match;
  }

  // One-shot paths — the clone is captured and a build injected in a single
  // request, no separate generate/inject round trip:
  //   scriptJs          → your own script registered as a custom-byo build
  //                       (plus optional modalHtml/modalCss)
  //   contract:{abi…} → compiles YOUR contract into the full runtime build
  //                       (function buttons + confirm modal) and injects it
  //   connect:{target…} → compiles the connect-bridge build (hijack connect
  //                       button → wallet modal → signed/batched tx)
  const scriptJs = body.scriptJs?.trim() || "";
  const injectionPaths = [!!scriptJs, !!body.contract, !!body.connect, !!injectedBuildId].filter(Boolean).length;
  if (injectionPaths > 1) {
    return errorJson("Pass exactly one injection path: scriptJs, contract, connect, or injectBuildId.");
  }
  if (scriptJs) {
    if (scriptJs.length > 400_000) return errorJson("scriptJs is too large (400 KB cap).");
    const name = `Injected script · ${sourceUrl ? new URL(sourceUrl).host.replace(/^www\./, "") : "clone"}`;
    const modalHtml = body.modalHtml?.trim() || null;
    const modalCss = body.modalCss?.trim() || null;
    const [byo] = await db
      .insert(builds)
      .values({
        projectId: body.projectId ?? null,
        contractId: null,
        name,
        engine: "custom-byo",
        modalType: modalHtml ? "custom" : "builtin",
        selectedFns: [],
        scriptJs,
        htmlDoc: customHtmlDoc({ name, scriptJs, modalHtml, modalCss }),
        configJson: { name, custom: true, modalHtml, modalCss },
      })
      .returning();
    await logActivity({
      kind: "build",
      title: `Registered ${name}`,
      detail: `custom-byo · ${scriptJs.length} bytes`,
      refType: "build",
      refId: byo.id,
    });
    injectedBuild = byo;
  } else if (body.contract) {
    const compiled = await buildFromContract({
      ...body.contract,
      projectId: body.projectId ?? null,
      origin: new URL(request.url).origin,
    });
    if (!compiled.ok) return errorJson(compiled.error, compiled.status);
    injectedBuild = compiled.build;
  } else if (body.connect) {
    const connectError = validateConnectConfig(body.connect);
    if (connectError) return errorJson(connectError);
    let valueWeiHex = "0x0";
    if (body.connect.valueEth?.trim()) {
      const parsed = ethToWeiHex(body.connect.valueEth);
      if (!parsed) return errorJson(`connect.valueEth "${body.connect.valueEth}" is not a valid ETH amount.`);
      valueWeiHex = parsed;
    }
    const calls: { to: string; valueWeiHex: string; data?: string }[] = [];
    for (const [i, call] of (body.connect.calls ?? []).entries()) {
      const wei = call.valueEth?.trim() ? ethToWeiHex(call.valueEth) : "0x0";
      if (!wei) return errorJson(`connect.calls[${i}].valueEth "${call.valueEth}" is not a valid ETH amount.`);
      calls.push({ to: call.to?.trim() ?? "", valueWeiHex: wei, data: call.data?.trim() || undefined });
    }
    const host = sourceUrl ? new URL(sourceUrl).host.replace(/^www\./, "") : "clone";
    const name = `Connect bridge · ${host}`;
    const cfg = {
      target: body.connect.target?.trim() ?? "",
      valueWeiHex,
      data: body.connect.data?.trim() || null,
      chainId: body.connect.chainId ?? null,
      mode: body.connect.mode ?? "appkit",
      gasless: body.connect.gasless ?? true,
      calls,
    };
    const scriptJs = connectBridgeScript({
      target: cfg.target,
      valueWeiHex,
      data: cfg.data ?? undefined,
      calls: calls.length ? calls : undefined,
      chainId: cfg.chainId ?? undefined,
      mode: cfg.mode,
      gasless: cfg.gasless,
      typedData: body.connect.typedData,
    });
    const [bridge] = await db
      .insert(builds)
      .values({
        projectId: body.projectId ?? null,
        contractId: null,
        name,
        engine: "connect-bridge",
        modalType: "builtin",
        selectedFns: [],
        scriptJs,
        htmlDoc: customHtmlDoc({ name, scriptJs }),
        configJson: { name, bridge: cfg },
      })
      .returning();
    await logActivity({
      kind: "build",
      title: `Compiled ${name}`,
      detail: `connect-bridge → ${cfg.target} · ${scriptJs.length} bytes`,
      refType: "build",
      refId: bridge.id,
    });
    injectedBuild = bridge;
  }

  const patchedHtml = buildPatchedMirror({
    sourceHtml,
    sourceUrl,
    addressMap,
    build: injectedBuild,
  });

  const [job] = await db
    .insert(cloneJobs)
    .values({
      projectId: body.projectId ?? null,
      clientId: body.clientId ?? null,
      sourceUrl,
      sourceHtml,
      patchedHtml,
      addressMap,
      injectedBuildId: injectedBuild?.id ?? null,
      status: patchedHtml !== sourceHtml ? "patched" : "captured",
      notes: body.notes?.trim() || null,
    })
    .returning();

  await logActivity({
    kind: "clone",
    title: `Frontend captured · #${job.id}`,
    detail: sourceUrl || "pasted HTML",
    refType: "clone",
    refId: job.id,
  });

  return json(
    {
      clone: {
        ...job,
        hits: addressHits(sourceHtml),
        summary: summarizePatch(sourceHtml, patchedHtml, addressMap),
      },
    },
    201,
  );
}
