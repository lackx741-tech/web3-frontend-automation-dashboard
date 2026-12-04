import { EVM_ADDRESS_RE, detectAddresses, isEvmAddress } from "@/lib/abi";
import { RUNTIME_DEPS } from "@/lib/runtime-deps";
import { WALLET_MODAL_JS } from "@/lib/wallet-modal";
import type { AddressHit } from "@/lib/types";

const HTML_COMMENT_RE = /<!--[\s\S]*?-->/g;

// Returns a human-readable problem with the map, or null if it is safe to apply.
// Keys and values must both be real EVM addresses — a malformed target would
// silently ship a broken frontend.
export function validateAddressMap(addressMap: Record<string, string>) {
  for (const [from, to] of Object.entries(addressMap)) {
    if (!isEvmAddress(from)) {
      return `"${from}" is not a valid EVM address (0x + 40 hex).`;
    }
    if (!to.trim()) continue; // blank = leave this address untouched
    if (!isEvmAddress(to)) {
      return `Remap target "${to}" for ${from} is not a valid EVM address.`;
    }
  }
  return null;
}

// Swap addresses in markup only — HTML comments are left untouched so
// reviewer annotations like <!-- old: 0x… --> still describe reality.
export function applyAddressMap(source: string, addressMap: Record<string, string>) {
  const normalized = new Map<string, string>();
  for (const [from, to] of Object.entries(addressMap)) {
    if (!from || !to) continue;
    normalized.set(from.toLowerCase(), to);
  }
  if (!normalized.size) return source;

  const swap = (segment: string) =>
    segment.replace(EVM_ADDRESS_RE, (match) => normalized.get(match.toLowerCase()) ?? match);

  let cursor = 0;
  let out = "";
  for (const comment of source.matchAll(HTML_COMMENT_RE)) {
    out += swap(source.slice(cursor, comment.index));
    out += comment[0];
    cursor = comment.index + comment[0].length;
  }
  out += swap(source.slice(cursor));
  return out;
}

export function injectRuntime(
  html: string,
  options: {
    scriptInline?: string;
    scriptSrc?: string;
    backendUrl?: string;
    modalHtml?: string | null;
    modalCss?: string | null;
    buildId?: number | null;
  },
) {
  let next = html;
  if (!/ethers@\d|ethers\.umd/i.test(next)) {
    next = insertBeforeCloseBody(next, `<script src="${RUNTIME_DEPS.ethersUrl}"><\/script>\n`);
  }

  // Custom modal assets land before the script so the DOM is ready when it runs.
  if (options.modalCss && !next.includes('id="nexus-modal-css"')) {
    next = insertBeforeCloseBody(next, `<style id="nexus-modal-css">\n${options.modalCss}\n</style>\n`);
  }
  if (options.modalHtml && !next.includes('id="nexus-modal"')) {
    next = insertBeforeCloseBody(next, `<div id="nexus-modal">${options.modalHtml}</div>\n`);
  }

  // window.NEXUS gives custom scripts a stable integration surface: which
  // build they belong to and how to phone home to this desk. Uses
  // location.origin so the mirror page logs here without hardcoding a host.
  if (options.buildId && !next.includes("window.NEXUS")) {
    const bootstrap = `<script id="nexus-bootstrap">
window.NEXUS_DEPS = ${JSON.stringify(RUNTIME_DEPS)};
window.NEXUS = {
  buildId: ${options.buildId},
  log: function (eventType, payload) {
    return fetch(location.origin + "/api/runtime/log", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ buildId: ${options.buildId}, eventType: eventType, payload: payload || {} }),
    }).catch(function () {});
  },
};
${WALLET_MODAL_JS}
<\/script>\n`;
    next = insertBeforeCloseBody(next, bootstrap);
  }

  if (options.scriptInline) {
    next = insertBeforeCloseBody(
      next,
      `<script id="nexus-runtime">\n${options.scriptInline}\n<\/script>\n`,
    );
  } else {
    const src = options.scriptSrc || "./script.js";
    if (!next.includes(src)) {
      next = insertBeforeCloseBody(next, `<script src="${src}"><\/script>\n`);
    }
  }

  if (!next.includes('id="nexus-actions"')) {
    next = insertBeforeCloseBody(next, '<div id="nexus-actions"></div>\n');
  }

  return next;
}

function insertBeforeCloseBody(html: string, snippet: string) {
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${snippet}</body>`);
  }
  return `${html}\n${snippet}`;
}

export function extractTitle(html: string) {
  const match = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  return match?.[1]?.trim() || "Captured frontend";
}

export function summarizePatch(source: string, patched: string, addressMap: Record<string, string>) {
  const before = detectAddresses(source);
  const after = detectAddresses(patched);
  const replacements = Object.entries(addressMap)
    .filter(([, to]) => Boolean(to))
    .map(([from, to]) => ({ from, to, hits: countAddress(source, from) }));

  return {
    title: extractTitle(source),
    bytesIn: source.length,
    bytesOut: patched.length,
    uniqueAddressesIn: before.length,
    uniqueAddressesOut: after.length,
    replacements,
    leftover: after.filter((hit) => !Object.values(addressMap).some((to) => to.toLowerCase() === hit.address)),
  };
}

function countAddress(source: string, address: string) {
  const key = address.toLowerCase();
  return (source.match(EVM_ADDRESS_RE) ?? []).filter((item) => item.toLowerCase() === key).length;
}

export function sampleClientHtml() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Helios Stake · Client frontend</title>
  <style>
    body { margin:0; font-family: Arial, sans-serif; background:#0c1220; color:#eef3ff; }
    header { padding:28px; border-bottom:1px solid #243047; }
    main { padding:28px; max-width:720px; }
    button { background:#6ee7d8; border:0; padding:12px 16px; border-radius:10px; font-weight:700; }
    .addr { font-family: monospace; color:#c9a46a; }
  </style>
</head>
<body>
  <header>
    <p>Helios Protocol</p>
    <h1>Stake HELI after presale</h1>
  </header>
  <main>
    <p>Staking contract: <span class="addr">0x1111111111111111111111111111111111111111</span></p>
    <p>Reward token: <span class="addr">0x2222222222222222222222222222222222222222</span></p>
    <button id="old-stake">Stake</button>
    <script>
      const STAKING = "0x1111111111111111111111111111111111111111";
      const REWARD = "0x2222222222222222222222222222222222222222";
      document.getElementById("old-stake").onclick = function () {
        alert("Legacy handler still points at " + STAKING);
      };
    </script>
  </main>
</body>
</html>`;
}

export async function fetchClientHtml(url: string) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "NEXUS-ReviewDesk/1.0 (authorized client capture)",
      Accept: "text/html,application/xhtml+xml",
    },
    redirect: "follow",
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Capture failed (${response.status})`);
  }
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("text") && !contentType.includes("html") && contentType) {
    throw new Error("URL did not return HTML.");
  }
  // response.url is the exact URL the content came from after redirects —
  // that is the URL the mirror must reproduce, not the one we asked for.
  return { html: await response.text(), finalUrl: response.url || url };
}

// Pin the page's base to the source URL so every relative href, src, and
// asset resolves against the client's real origin — the patched page then
// renders as an exact mirror of the site it was captured from.
export function withBaseHref(html: string, baseUrl: string | null) {
  if (!baseUrl || !/^https?:\/\//i.test(baseUrl)) return html;
  if (/<base[\s>]/i.test(html)) return html;
  const tag = `<base href="${baseUrl.replace(/"/g, "&quot;")}" />`;
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (match) => `${match}\n  ${tag}`);
  }
  return `${tag}\n${html}`;
}

// One place that produces a patched mirror: remap → runtime → base.
// Both the capture route and the re-patch route must stay identical.
export function buildPatchedMirror(input: {
  sourceHtml: string;
  sourceUrl: string | null;
  addressMap: Record<string, string>;
  build?: {
    id: number;
    scriptJs: string;
    configJson?: Record<string, unknown> | null;
  } | null;
}) {
  const cfg = input.build?.configJson ?? {};
  const remapped = applyAddressMap(input.sourceHtml, input.addressMap);
  const injected = input.build
    ? injectRuntime(remapped, {
        scriptInline: input.build.scriptJs,
        modalHtml: typeof cfg.modalHtml === "string" ? cfg.modalHtml : null,
        modalCss: typeof cfg.modalCss === "string" ? cfg.modalCss : null,
        buildId: input.build.id,
      })
    : remapped;
  return withBaseHref(injected, input.sourceUrl);
}

// Standalone HTML document for a bring-your-own build — mirrors the same
// injection layout so the saved htmlDoc previews exactly what gets spliced
// into a cloned page.
export function customHtmlDoc(input: {
  name: string;
  scriptJs: string;
  modalHtml?: string | null;
  modalCss?: string | null;
  buildId?: number | null;
}) {
  const shell = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${input.name}</title>
</head>
<body>
</body>
</html>`;
  return injectRuntime(shell, {
    scriptInline: input.scriptJs,
    modalHtml: input.modalHtml,
    modalCss: input.modalCss,
    buildId: input.buildId,
  });
}

export function addressHits(html: string): AddressHit[] {
  return detectAddresses(html);
}

// ---------------------------------------------------------------------------
// Mirror preparation — real-world sites are JS-rendered SPAs. Serving their
// captured shell is not enough:
//   * <script type="module"> is always fetched with CORS, so a bundle hosted
//     on the client origin is blocked when the mirror runs on this desk.
//     Module srcs are rewritten through /api/proxy/<host>/<path>; relative
//     imports inside the bundle resolve under the proxy path automatically.
//   * integrity= breaks once we patch the HTML.
//   * crossorigin= on plain script/link tags forces CORS we don't need.
//   * CSP <meta> tags can forbid our injected runtime outright.
// Run at serve time so previously captured clones get the fix retroactively.
// ---------------------------------------------------------------------------

const CSP_META_RE = /<meta\b[^>]*http-equiv\s*=\s*["']?content-security-policy["']?[^>]*>/gi;
const INTEGRITY_ATTR_RE = /\s+integrity\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi;
const CROSSORIGIN_ATTR_RE = /\s+crossorigin(\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/gi;
const MODULE_SCRIPT_TAG_RE = /<script\b[^>]*\btype\s*=\s*["']?module["']?[^>]*>/gi;
const MODULEPRELOAD_TAG_RE = /<link\b[^>]*\brel\s*=\s*["']?modulepreload["']?[^>]*>/gi;
const SRC_ATTR_RE = /\b(src|href)\s*=\s*("([^"]*)"|'([^']*)'|[^\s>]+)/i;

function stripMirroringBlockers(html: string) {
  return html
    .replace(CSP_META_RE, "")
    .replace(INTEGRITY_ATTR_RE, "")
    .replace(CROSSORIGIN_ATTR_RE, "");
}

function proxyUrlFor(rawUrl: string, sourceUrl: string, proxyBase: string) {
  try {
    const absolute = new URL(rawUrl, sourceUrl);
    if (!/^https?:$/i.test(absolute.protocol)) return rawUrl;
    return `${proxyBase}/api/proxy/${absolute.host}${absolute.pathname}${absolute.search}`;
  } catch {
    return rawUrl;
  }
}

function rewriteTagAsset(tag: string, sourceUrl: string, proxyBase: string) {
  return tag.replace(SRC_ATTR_RE, (whole, attr: string, _quoted: string, dq: string, sq: string) => {
    const value = dq ?? sq ?? whole.split("=").slice(1).join("=").trim();
    const proxied = proxyUrlFor(value, sourceUrl, proxyBase);
    return `${attr}="${proxied}"`;
  });
}

export function prepareMirrorHtml(
  html: string,
  sourceUrl: string | null,
  proxyBase = "",
  cloneId?: number,
) {
  const cleaned = stripMirroringBlockers(html);
  if (!sourceUrl || !/^https?:/i.test(sourceUrl)) return cleaned;
  // Registration + scope use absolute URLs — <base href> would otherwise
  // resolve both against the source origin. Head-start placement means the
  // worker controls the page before deferred module scripts execute.
  const swSnippet =
    `<script>if("serviceWorker"in navigator)navigator.serviceWorker.register("${proxyBase}/nexus-mirror-sw.js",{scope:"${proxyBase}/"}).catch(function(){})<\/script>`;

  // SPAs route on location.pathname — our /api/clones/<id>/mirror path
  // matches no client route and renders a blank page. Rewriting the visible
  // URL to the source's real path before the bundle boots lets the app's
  // router resolve the correct route. nxclone keeps the clone id discoverable
  // for the service worker after the path changes.
  let historySnippet = "";
  if (cloneId != null) {
    try {
      const src = new URL(sourceUrl);
      const path = src.pathname === "/" ? "/" : src.pathname;
      const extra = src.search ? `&${src.search.slice(1)}` : "";
      historySnippet =
        `<script>try{history.replaceState(null,"","${proxyBase}${path}?nxclone=${cloneId}${extra}")}catch(e){}<\/script>`;
    } catch {
      /* keep original path if the url is unparsable */
    }
  }

  return cleaned
    .replace(/<head[^>]*>/i, (tag) => tag + swSnippet + historySnippet)
    .replace(MODULE_SCRIPT_TAG_RE, (tag) => rewriteTagAsset(tag, sourceUrl, proxyBase))
    .replace(MODULEPRELOAD_TAG_RE, (tag) => rewriteTagAsset(tag, sourceUrl, proxyBase));
}
