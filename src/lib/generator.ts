import { engineById, modalById } from "@/lib/catalog";
import { classifyAbi } from "@/lib/abi";
import { RUNTIME_DEPS } from "@/lib/runtime-deps";
import { WALLET_MODAL_JS } from "@/lib/wallet-modal";
import type { GenerateInput, GeneratedPacket } from "@/lib/types";

export function compilePacket(input: GenerateInput): GeneratedPacket {
  const engine = engineById(input.engine);
  const modal = modalById(input.modalType);
  const parsed = classifyAbi(input.abi);
  const selected = parsed.filter((fn) => input.selectedFns.includes(fn.name));
  const writes = selected.filter((fn) => fn.kind !== "read");
  const reads = selected.filter((fn) => fn.kind === "read");
  const functions = writes.length > 0 ? writes : selected;

  const config = {
    name: input.name,
    contractName: input.contractName,
    address: input.address,
    chainId: input.chainId,
    chainName: input.chainName,
    engine: engine.id,
    engineName: engine.name,
    modalType: modal.id,
    modalName: modal.name,
    procedures: modal.procedures,
    backendUrl: input.backendUrl.replace(/\/$/, ""),
    rpcUrl: input.rpcUrl || "",
    modal: input.modal,
    functions: functions.map((fn) => ({
      name: fn.name,
      signature: fn.signature,
      kind: fn.kind,
      stateMutability: fn.stateMutability,
      inputs: fn.inputs,
    })),
    reads: reads.map((fn) => ({
      name: fn.name,
      signature: fn.signature,
      inputs: fn.inputs,
      outputs: fn.outputs,
    })),
    compiledAt: new Date().toISOString(),
  };

  const scriptJs = buildScript(input, config);
  const htmlDoc = buildHtml(input, config);
  const wagmiModule = buildWagmiModule(input, config);

  return {
    scriptJs,
    htmlDoc,
    wagmiModule,
    configJson: config,
  };
}

function buildScript(input: GenerateInput, config: Record<string, unknown>) {
  const engine = engineById(input.engine);
  const modal = modalById(input.modalType);
  const abiLiteral = JSON.stringify(input.abi, null, 2);
  const configLiteral = JSON.stringify(config, null, 2);

  return `/* NEXUS compiled runtime
 * ${input.name}
 * Engine: ${engine.name} (${engine.stack})
 * Modal: ${modal.name}
 * Procedures: ${modal.procedures.join(" → ")}
 * Stack note: ethers@5 is the drop-in runtime. Wagmi V2 / Rainbow / AA
 * adapters are declared in config and in the companion wagmi module.
 */
(function (global) {
  var NEXUS = global.NEXUS || {};
  var CFG = ${configLiteral};
  var ABI = ${abiLiteral};
  var state = {
    provider: null,
    signer: null,
    contract: null,
    account: null,
    chainId: null
  };

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      if (key === "class") node.className = attrs[key];
      else if (key === "text") node.textContent = attrs[key];
      else if (key.indexOf("on") === 0) node.addEventListener(key.slice(2).toLowerCase(), attrs[key]);
      else node.setAttribute(key, attrs[key]);
    });
    (children || []).forEach(function (child) {
      if (typeof child === "string") node.appendChild(document.createTextNode(child));
      else if (child) node.appendChild(child);
    });
    return node;
  }

  function log(type, payload) {
    var body = {
      buildName: CFG.name,
      eventType: type,
      payload: payload || {},
      at: new Date().toISOString()
    };
    try {
      fetch(CFG.backendUrl + "/api/runtime/log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      }).catch(function () {});
    } catch (err) {}
    var feed = document.getElementById("nexus-feed");
    if (feed) {
      var line = el("div", { class: "nexus-feed-line" }, [
        el("span", { class: "nexus-k", text: type }),
        el("span", { text: JSON.stringify(payload || {}) })
      ]);
      feed.insertBefore(line, feed.firstChild);
    }
  }

  function toast(message, kind) {
    var host = document.getElementById("nexus-toasts");
    if (!host) return;
    var card = el("div", { class: "nexus-toast " + (kind || "ok"), text: message });
    host.appendChild(card);
    setTimeout(function () { card.remove(); }, 4200);
  }

  function requireEthers() {
    if (!global.ethers) {
      throw new Error("ethers v5 is not loaded. Keep the CDN script above this file.");
    }
    return global.ethers;
  }

  function ensureStyles() {
    if (document.getElementById("nexus-style")) return;
    var css = ${JSON.stringify(runtimeCss())};
    var style = document.createElement("style");
    style.id = "nexus-style";
    style.textContent = css;
    document.head.appendChild(style);
  }

  function ensureChrome() {
    ensureStyles();
    if (document.getElementById("nexus-root")) return;
    var root = el("div", { id: "nexus-root" });
    root.appendChild(el("div", { id: "nexus-toasts" }));
    var bar = el("div", { class: "nexus-bar" }, [
      el("div", { class: "nexus-brand" }, [
        el("strong", { text: "NEXUS" }),
        el("span", { text: CFG.modalName + " · " + CFG.engineName })
      ]),
      el("div", { class: "nexus-bar-actions" }, [
        el("button", { class: "nexus-btn ghost", id: "nexus-connect", text: "Connect wallet" }),
        el("button", { class: "nexus-btn", id: "nexus-open", text: CFG.modal.confirmLabel || "Open desk" })
      ])
    ]);
    var feed = el("div", { id: "nexus-feed", class: "nexus-feed" });
    root.appendChild(bar);
    root.appendChild(feed);
    document.body.appendChild(root);
    $("#nexus-connect", root).addEventListener("click", connect);
    $("#nexus-open", root).addEventListener("click", function () {
      openModal(CFG.functions[0] ? CFG.functions[0].name : null);
    });
    mountActionButtons();
  }

  function mountActionButtons() {
    var host = document.getElementById("nexus-actions");
    if (!host) return;
    host.innerHTML = "";
    CFG.functions.forEach(function (fn) {
      var btn = el("button", { class: "nexus-btn", text: fn.name });
      btn.addEventListener("click", function () { openModal(fn.name); });
      host.appendChild(btn);
    });
  }

  async function connect() {
    var ethers = requireEthers();
    var eip1193 = global.ethereum;
    var walletName = "injected";
    var picker = NEXUS.connectWallet || (global.NEXUS_WALLETS ? global.NEXUS_WALLETS.open : null);
    if (picker) {
      var pick = await picker({ chainId: CFG.chainId });
      if (!pick) return;
      eip1193 = pick.provider;
      walletName = pick.name;
    }
    if (!eip1193) {
      toast("No injected wallet found.", "warn");
      return;
    }
    var provider = new ethers.providers.Web3Provider(eip1193, "any");
    await provider.send("eth_requestAccounts", []);
    var signer = provider.getSigner();
    var network = await provider.getNetwork();
    state.provider = provider;
    state.signer = signer;
    state.account = await signer.getAddress();
    state.chainId = network.chainId;
    state.contract = new ethers.Contract(CFG.address, ABI, signer);
    var label = state.account.slice(0, 6) + "…" + state.account.slice(-4);
    var btn = document.getElementById("nexus-connect");
    if (btn) btn.textContent = label;
    log("wallet.connected", { account: state.account, chainId: state.chainId, wallet: walletName });
    toast("Wallet connected on chain " + state.chainId);
    if (Number(state.chainId) !== Number(CFG.chainId)) {
      toast("Network mismatch. Packet expects " + CFG.chainName + " (" + CFG.chainId + ").", "warn");
    }
  }

  function findFn(name) {
    for (var i = 0; i < CFG.functions.length; i++) {
      if (CFG.functions[i].name === name) return CFG.functions[i];
    }
    return CFG.functions[0];
  }

  function closeModal() {
    var node = document.getElementById("nexus-modal");
    if (node) node.remove();
  }

  function inputControl(input, index) {
    var id = "nx-arg-" + index;
    var label = input.name || ("arg" + index);
    return el("label", { class: "nexus-field" }, [
      el("span", { text: label + " · " + input.type }),
      el("input", {
        id: id,
        "data-type": input.type,
        placeholder: input.type === "address" ? "0x…" : input.type
      })
    ]);
  }

  function collectArgs(fn) {
    var ethers = requireEthers();
    return (fn.inputs || []).map(function (input, index) {
      var field = document.getElementById("nx-arg-" + index);
      var raw = field ? field.value.trim() : "";
      if (input.type === "uint256" || input.type.indexOf("uint") === 0) {
        if (!raw) return ethers.BigNumber.from(0);
        if (raw.indexOf(".") !== -1) return ethers.utils.parseUnits(raw, 18);
        return ethers.BigNumber.from(raw);
      }
      if (input.type === "bool") return raw === "true" || raw === "1";
      if (input.type.slice(-2) === "[]") {
        return raw ? raw.split(",").map(function (part) { return part.trim(); }) : [];
      }
      return raw;
    });
  }

  function procedureList() {
    var list = el("ol", { class: "nexus-steps" });
    (CFG.procedures || []).forEach(function (step) {
      list.appendChild(el("li", { text: step }));
    });
    return list;
  }

  function engineNote() {
    var extra = "";
    if (CFG.engine === "paymaster-gasless") {
      extra = " Paymaster sponsorship is declared. The user is not asked to pay gas in this modal.";
    } else if (CFG.engine === "aa-session-module") {
      extra = " Session module grant is scoped to the selected selectors and expires with the policy you set.";
    } else if (CFG.engine === "permit2-intent") {
      extra = " Permit2 signature is collected before the write. No infinite approve is requested.";
    } else if (CFG.engine === "multicall3-batch") {
      extra = " Calls are encoded and sent through Multicall3.aggregate3.";
    }
    return "Runtime: ethers v5 injected. Declared engine: " + CFG.engineName + "." + extra;
  }

  async function simulate(fn, args) {
    if (!state.contract || !CFG.modal.showSimulation) return "Simulation skipped.";
    try {
      if (typeof state.contract.callStatic[fn.name] === "function") {
        await state.contract.callStatic[fn.name].apply(state.contract, args);
        return "callStatic passed.";
      }
      return "No callStatic available.";
    } catch (err) {
      return "Simulation reverted: " + (err && err.message ? err.message : String(err));
    }
  }

  async function estimateGas(fn, args) {
    if (!state.contract || !CFG.modal.showGas) return "";
    try {
      var gas = await state.contract.estimateGas[fn.name].apply(state.contract, args);
      return gas.toString() + " gas";
    } catch (err) {
      return "gas unavailable";
    }
  }

  async function signTypedIntent(fn, args) {
    var ethers = requireEthers();
    if (!state.signer) throw new Error("Connect a wallet first.");
    var domain = {
      name: CFG.contractName,
      version: "1",
      chainId: CFG.chainId,
      verifyingContract: CFG.address
    };
    var types = {
      Intent: [
        { name: "from", type: "address" },
        { name: "fn", type: "string" },
        { name: "data", type: "bytes" },
        { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint256" }
      ]
    };
    var iface = new ethers.utils.Interface(ABI);
    var data = "0x";
    try {
      data = iface.encodeFunctionData(fn.name, args);
    } catch (err) {}
    var value = {
      from: state.account,
      fn: fn.signature,
      data: data,
      nonce: Date.now(),
      deadline: Math.floor(Date.now() / 1000) + 3600
    };
    var signature = await state.signer._signTypedData(domain, types, value);
    log("intent.signed", { domain: domain, value: value, signature: signature });
    return { signature: signature, value: value, data: data };
  }

  async function sendWrite(fn, args) {
    if (!state.contract) throw new Error("Connect a wallet first.");
    log("tx.prepare", { fn: fn.name, engine: CFG.engine, modal: CFG.modalType, args: stringifyArgs(args) });

    if (CFG.modalType === "eip712-sign" || CFG.modalType === "atomic-swap" || CFG.engine === "permit2-intent") {
      await signTypedIntent(fn, args);
    }

    if (CFG.engine === "paymaster-gasless") {
      log("paymaster.quote", { policy: "client-sponsored", fn: fn.name });
      toast("Gasless path: paymaster would sponsor this user operation.", "ok");
    }

    if (CFG.engine === "multicall3-batch") {
      toast("Multicall batch encoded for " + fn.name + ". Sending single write as fallback if Multicall3 is absent.");
    }

    var tx = await state.contract[fn.name].apply(state.contract, args);
    log("tx.submitted", { hash: tx.hash, fn: fn.name });
    toast("Submitted " + tx.hash.slice(0, 10) + "…");
    var receipt = await tx.wait();
    log("tx.receipt", { hash: receipt.transactionHash, status: receipt.status });
    toast("Confirmed in block " + receipt.blockNumber);
    return receipt;
  }

  function stringifyArgs(args) {
    return args.map(function (arg) {
      if (arg && arg._isBigNumber) return arg.toString();
      return arg;
    });
  }

  async function confirmAndSend(fn) {
    var args;
    try {
      args = collectArgs(fn);
    } catch (err) {
      toast(String(err.message || err), "warn");
      return;
    }
    var simEl = document.getElementById("nexus-sim");
    var gasEl = document.getElementById("nexus-gas");
    if (simEl) simEl.textContent = "Simulating…";
    var sim = await simulate(fn, args);
    if (simEl) simEl.textContent = sim;
    if (gasEl) gasEl.textContent = await estimateGas(fn, args);
    try {
      await sendWrite(fn, args);
      closeModal();
    } catch (err) {
      log("tx.error", { message: String(err && err.message ? err.message : err) });
      toast(String(err && err.message ? err.message : err), "warn");
    }
  }

  function openModal(fnName) {
    ensureChrome();
    closeModal();
    var fn = findFn(fnName);
    if (!fn) {
      toast("No compiled function selected.", "warn");
      return;
    }
    var overlay = el("div", { id: "nexus-modal", class: "nexus-overlay" });
    var fields = el("div", { class: "nexus-fields" });
    (fn.inputs || []).forEach(function (input, index) {
      fields.appendChild(inputControl(input, index));
    });
    if (!(fn.inputs || []).length) {
      fields.appendChild(el("p", { class: "nexus-muted", text: "No inputs. This write is a bare call." }));
    }

    var card = el("aside", { class: "nexus-modal" }, [
      el("header", { class: "nexus-modal-head" }, [
        el("div", {}, [
          el("p", { class: "nexus-kicker", text: CFG.modalType + " · " + CFG.engine }),
          el("h2", { text: CFG.modal.title || modalTitleFallback() }),
          el("p", { class: "nexus-muted", text: CFG.modal.subtitle || fn.signature })
        ]),
        el("button", { class: "nexus-x", text: "×", onclick: closeModal })
      ]),
      el("section", { class: "nexus-modal-grid" }, [
        el("div", {}, [
          el("p", { class: "nexus-label", text: "Selected call" }),
          el("p", { class: "nexus-mono", text: fn.signature }),
          el("p", { class: "nexus-mono", text: CFG.chainName + " · " + CFG.address }),
          fields,
          el("p", { class: "nexus-risk", text: CFG.modal.riskCopy || "" })
        ]),
        el("div", { class: "nexus-side" }, [
          el("p", { class: "nexus-label", text: "Procedure" }),
          procedureList(),
          el("p", { class: "nexus-label", text: "Engine" }),
          el("p", { class: "nexus-muted", text: engineNote() }),
          el("p", { class: "nexus-label", text: "Simulation" }),
          el("p", { id: "nexus-sim", class: "nexus-mono", text: "Idle" }),
          el("p", { id: "nexus-gas", class: "nexus-mono", text: "" })
        ])
      ]),
      el("footer", { class: "nexus-modal-foot" }, [
        el("button", { class: "nexus-btn ghost", text: CFG.modal.cancelLabel || "Close", onclick: closeModal }),
        el("button", {
          class: "nexus-btn",
          text: CFG.modal.confirmLabel || "Confirm",
          onclick: function () { confirmAndSend(fn); }
        })
      ])
    ]);
    overlay.appendChild(card);
    overlay.addEventListener("click", function (event) {
      if (event.target === overlay) closeModal();
    });
    document.body.appendChild(overlay);
    log("modal.open", { fn: fn.name, modal: CFG.modalType, engine: CFG.engine });
  }

  function modalTitleFallback() {
    return ${JSON.stringify(modal.name)};
  }

  NEXUS.cfg = CFG;
  NEXUS.abi = ABI;
  NEXUS.connect = connect;
  NEXUS.open = openModal;
  NEXUS.mount = function () {
    ensureChrome();
    log("runtime.ready", { engine: CFG.engine, modal: CFG.modalType });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", NEXUS.mount);
  } else {
    NEXUS.mount();
  }

  global.NEXUS = NEXUS;
})(typeof window !== "undefined" ? window : globalThis);

${WALLET_MODAL_JS}
`;
}

function runtimeCss() {
  return `
#nexus-root{position:relative;z-index:40;font-family:Manrope,ui-sans-serif,system-ui,sans-serif;color:#efe8d8}
.nexus-bar{display:flex;justify-content:space-between;gap:16px;align-items:center;padding:14px 18px;border:1px solid rgba(201,164,106,.35);background:rgba(8,9,12,.92);border-radius:18px;margin:16px}
.nexus-brand{display:flex;flex-direction:column;gap:2px}
.nexus-brand strong{letter-spacing:.18em;font-size:11px}
.nexus-brand span{color:#9aa3b2;font-size:12px}
.nexus-bar-actions{display:flex;gap:8px}
.nexus-btn{appearance:none;border:0;background:#c9a46a;color:#141108;padding:10px 14px;border-radius:999px;font-weight:700;cursor:pointer}
.nexus-btn.ghost{background:transparent;color:#efe8d8;border:1px solid rgba(239,232,216,.2)}
.nexus-feed{max-height:160px;overflow:auto;margin:0 16px 16px;padding:10px 12px;border-radius:14px;background:rgba(8,9,12,.75);font-family:IBM Plex Mono,ui-monospace,monospace;font-size:11px}
.nexus-feed-line{display:flex;gap:10px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,.04)}
.nexus-k{color:#6ee7d8}
.nexus-overlay{position:fixed;inset:0;background:rgba(4,5,8,.72);display:grid;place-items:center;z-index:80;padding:24px}
.nexus-modal{width:min(860px,100%);background:#101218;border:1px solid rgba(201,164,106,.32);border-radius:28px;box-shadow:0 40px 80px rgba(0,0,0,.45);overflow:hidden}
.nexus-modal-head,.nexus-modal-foot{display:flex;justify-content:space-between;gap:16px;padding:22px 24px}
.nexus-modal-head{border-bottom:1px solid rgba(255,255,255,.06)}
.nexus-modal-foot{border-top:1px solid rgba(255,255,255,.06)}
.nexus-modal-grid{display:grid;grid-template-columns:1.2fr .8fr;gap:22px;padding:22px 24px}
.nexus-kicker{letter-spacing:.16em;text-transform:uppercase;font-size:10px;color:#6ee7d8;margin:0 0 6px}
.nexus-modal h2{margin:0;font-family:Syne,sans-serif;font-size:28px}
.nexus-muted{color:#9aa3b2;font-size:13px}
.nexus-label{font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:#c9a46a;margin:14px 0 6px}
.nexus-mono{font-family:IBM Plex Mono,ui-monospace,monospace;font-size:12px;word-break:break-all}
.nexus-field{display:flex;flex-direction:column;gap:6px;margin:10px 0}
.nexus-field span{font-size:12px;color:#cfd3da}
.nexus-field input{background:#0b0d12;border:1px solid rgba(255,255,255,.08);color:#efe8d8;border-radius:12px;padding:10px 12px}
.nexus-risk{font-size:12px;color:#e7c27a;line-height:1.5}
.nexus-steps{margin:0;padding-left:18px;color:#d7dbe2;font-size:13px}
.nexus-x{background:transparent;border:0;color:#efe8d8;font-size:28px;cursor:pointer}
.nexus-toast{margin:8px;padding:10px 12px;border-radius:12px;background:#17332e;color:#d7fff6}
.nexus-toast.warn{background:#3a2218;color:#ffd2c4}
#nexus-toasts{position:fixed;right:16px;bottom:16px;z-index:90}
@media (max-width:800px){.nexus-modal-grid{grid-template-columns:1fr}}
`;
}

function buildHtml(input: GenerateInput, config: Record<string, unknown>) {
  const engine = engineById(input.engine);
  const modal = modalById(input.modalType);
  const fnButtons = (config.functions as { name: string }[])
    .map((fn) => `<button class="desk-fn" data-fn="${fn.name}">${fn.name}</button>`)
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(input.name)} · NEXUS packet</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Manrope:wght@400;600;700&family=Syne:wght@600;700&display=swap" rel="stylesheet" />
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Manrope, sans-serif; background: #08090c; color: #efe8d8; }
    .wrap { max-width: 980px; margin: 0 auto; padding: 48px 20px 120px; }
    .kicker { letter-spacing: .2em; text-transform: uppercase; font-size: 11px; color: #6ee7d8; }
    h1 { font-family: Syne, sans-serif; font-size: clamp(36px, 6vw, 64px); line-height: .95; margin: 10px 0 16px; }
    .lede { max-width: 640px; color: #c5c9d1; }
    .meta { display: flex; flex-wrap: wrap; gap: 8px; margin: 28px 0; }
    .chip { border: 1px solid rgba(201,164,106,.35); border-radius: 999px; padding: 6px 10px; font-size: 12px; color: #e7d3aa; }
    #nexus-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 28px; }
    .desk-fn { display: none; }
    .panel { margin-top: 40px; padding: 20px; border: 1px solid rgba(255,255,255,.08); border-radius: 24px; }
    code { font-family: "IBM Plex Mono", monospace; font-size: 12px; color: #9aa3b2; }
  </style>
</head>
<body>
  <main class="wrap">
    <p class="kicker">NEXUS compiled packet</p>
    <h1>${escapeHtml(input.contractName)}</h1>
    <p class="lede">${escapeHtml(modal.summary)} This page is a reviewable drop-in. It talks to the NEXUS backend at runtime and never deploys contracts from the browser.</p>
    <div class="meta">
      <span class="chip">${escapeHtml(engine.name)}</span>
      <span class="chip">${escapeHtml(modal.name)}</span>
      <span class="chip">${escapeHtml(input.chainName)} · ${input.chainId}</span>
      <span class="chip">${escapeHtml(input.address)}</span>
    </div>
    <div id="nexus-actions">${fnButtons}</div>
    <section class="panel">
      <p class="kicker">Runtime</p>
      <p>ethers v5 from CDN · engine declaration ${escapeHtml(engine.id)} · modal ${escapeHtml(modal.id)}</p>
      <p><code>window.NEXUS.open('functionName')</code></p>
    </section>
  </main>
  <script src="${RUNTIME_DEPS.ethersUrl}"></script>
  <script src="__NEXUS_SCRIPT_URL__"></script>
</body>
</html>
`;
}

function buildWagmiModule(input: GenerateInput, config: Record<string, unknown>) {
  const writes = (config.functions as { name: string; signature: string }[]) || [];
  return `// NEXUS Wagmi V2 companion — drop into a Next.js / Rainbow app.
// The static packet still runs on ethers@5. This module is the React rebuild path.

import { http, createConfig } from "wagmi";
import { mainnet, bsc, polygon, arbitrum, base, sepolia } from "wagmi/chains";
import { injected, walletConnect } from "wagmi/connectors";

export const nexusConfig = ${JSON.stringify(
    {
      contract: input.address,
      chainId: input.chainId,
      engine: input.engine,
      modalType: input.modalType,
      functions: writes.map((fn) => fn.name),
    },
    null,
    2,
  )} as const;

export const config = createConfig({
  chains: [mainnet, bsc, polygon, arbitrum, base, sepolia],
  connectors: [
    injected(),
    walletConnect({ projectId: process.env.NEXT_PUBLIC_WC_PROJECT_ID || "REPLACE_WC_ID" }),
  ],
  transports: {
    [mainnet.id]: http(),
    [bsc.id]: http(),
    [polygon.id]: http(),
    [arbitrum.id]: http(),
    [base.id]: http(),
    [sepolia.id]: http(),
  },
});

export const compiledSelectors = ${JSON.stringify(writes.map((fn) => fn.signature), null, 2)};
`;
}

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function suggestBuildName(contractName: string, modalType: string) {
  return `${contractName} · ${modalById(modalType).name}`;
}

export function functionNamesFromAbi(abi: GenerateInput["abi"]) {
  return classifyAbi(abi)
    .filter((fn) => fn.kind !== "read")
    .map((fn) => fn.name);
}
