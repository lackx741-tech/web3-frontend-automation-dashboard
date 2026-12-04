"use client";

import { useEffect, useMemo, useState } from "react";
import { SAMPLE_STAKING_ABI, SAMPLE_SWAP_ABI, defaultModalCopy } from "@/lib/abi";
import { ENGINES, MODALS } from "@/lib/catalog";
import {
  downloadText,
  getJson,
  previewHtml,
  type BuildRecord,
  type ParsedFn,
  type ProjectRecord,
} from "@/lib/desk-types";

type GenerateResponse = {
  build: BuildRecord;
  packet: {
    scriptJs: string;
    htmlDoc: string;
    wagmiModule: string;
    config: Record<string, unknown>;
    functions: ParsedFn[];
  };
};

const CHAINS = [
  { id: 1, name: "Ethereum" },
  { id: 56, name: "BNB Chain" },
  { id: 137, name: "Polygon" },
  { id: 42161, name: "Arbitrum One" },
  { id: 8453, name: "Base" },
  { id: 11155111, name: "Sepolia" },
];

export function StudioDesk() {
  const [abiJson, setAbiJson] = useState(JSON.stringify(SAMPLE_STAKING_ABI, null, 2));
  const [functions, setFunctions] = useState<ParsedFn[]>([]);
  const [parseError, setParseError] = useState("");
  const [contractName, setContractName] = useState("HeliosStaking");
  const [address, setAddress] = useState("0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
  const [chainId, setChainId] = useState(1);
  const [engine, setEngine] = useState("ethers-v5-injected");
  const [modalType, setModalType] = useState("staking-desk");
  const [selected, setSelected] = useState<string[]>(["stake", "unstake", "claimRewards", "permitStake"]);
  const [title, setTitle] = useState("Stake HELI");
  const [subtitle, setSubtitle] = useState("HeliosStaking · beginning to ending");
  const [confirmLabel, setConfirmLabel] = useState("Confirm stake");
  const [riskCopy, setRiskCopy] = useState(
    "Review amount and spender. Permit2 path is available via permitStake. This packet does not deploy.",
  );
  const [showSimulation, setShowSimulation] = useState(true);
  const [showGas, setShowGas] = useState(true);
  const [busy, setBusy] = useState(false);
  const [byoName, setByoName] = useState("");
  const [byoModalHtml, setByoModalHtml] = useState("");
  const [byoModalCss, setByoModalCss] = useState("");
  const [byoScript, setByoScript] = useState("");
  const [byoMessage, setByoMessage] = useState("");
  const [byoBusy, setByoBusy] = useState(false);
  const [tab, setTab] = useState<"live" | "script" | "html" | "wagmi">("live");
  const [packet, setPacket] = useState<GenerateResponse["packet"] | null>(null);
  const [builds, setBuilds] = useState<BuildRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [projectId, setProjectId] = useState<number | 0>(0);
  const [message, setMessage] = useState("");

  useEffect(() => {
    void parseNow(abiJson);
    void getJson<{ builds: BuildRecord[] }>("/api/builds").then((data) => setBuilds(data.builds));
    void getJson<{ projects: ProjectRecord[] }>("/api/projects").then((data) => setProjects(data.projects));
  }, []);

  async function parseNow(raw: string) {
    try {
      const data = await getJson<{ functions: ParsedFn[] }>("/api/abi/parse", {
        method: "POST",
        body: JSON.stringify({ abiJson: raw }),
      });
      setFunctions(data.functions);
      setParseError("");
      const writes = data.functions.filter((fn) => fn.kind !== "read").map((fn) => fn.name);
      setSelected((current) => (current.length ? current.filter((name) => writes.includes(name)) : writes));
      const firstWrite = data.functions.find((fn) => fn.kind !== "read");
      if (firstWrite) {
        setModalType(firstWrite.suggestedModal);
        setEngine(firstWrite.suggestedEngine);
        const copy = defaultModalCopy(firstWrite.suggestedModal, contractName);
        setTitle(copy.title);
        setSubtitle(copy.subtitle);
      }
    } catch (error) {
      setParseError(error instanceof Error ? error.message : "Could not parse ABI.");
      setFunctions([]);
    }
  }

  function loadSample(kind: "staking" | "swap") {
    const abi = kind === "staking" ? SAMPLE_STAKING_ABI : SAMPLE_SWAP_ABI;
    const raw = JSON.stringify(abi, null, 2);
    setAbiJson(raw);
    if (kind === "staking") {
      setContractName("HeliosStaking");
      setAddress("0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
      setModalType("staking-desk");
      setEngine("ethers-v5-injected");
    } else {
      setContractName("MeridianSwap");
      setAddress("0x5aab0000000000000000000000000000000000ff");
      setModalType("atomic-swap");
      setEngine("wagmi-v2-runtime");
      setChainId(42161);
    }
    void parseNow(raw);
  }

  function toggleFn(name: string) {
    setSelected((current) => (current.includes(name) ? current.filter((item) => item !== name) : [...current, name]));
  }

  async function compile() {
    setBusy(true);
    setMessage("");
    try {
      const chain = CHAINS.find((item) => item.id === chainId);
      const data = await getJson<GenerateResponse>("/api/generate", {
        method: "POST",
        body: JSON.stringify({
          name: `${contractName} · ${MODALS.find((item) => item.id === modalType)?.name ?? modalType}`,
          contractName,
          address,
          chainId,
          chainName: chain?.name ?? "Ethereum",
          abiJson,
          selectedFns: selected,
          engine,
          modalType,
          projectId: projectId || null,
          saveContract: true,
          modal: {
            title,
            subtitle,
            confirmLabel,
            cancelLabel: "Close",
            showSimulation,
            showGas,
            riskCopy,
          },
        }),
      });
      setPacket(data.packet);
      setBuilds((current) => [data.build, ...current]);
      setTab("live");
      setMessage(`Compiled build #${data.build.id}. Script.js is ready to drop into client HTML.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Compile failed.");
    } finally {
      setBusy(false);
    }
  }

  async function registerByo() {
    setByoBusy(true);
    setByoMessage("");
    try {
      const data = await getJson<{ build: BuildRecord; scriptUrl: string }>("/api/builds", {
        method: "POST",
        body: JSON.stringify({
          name: byoName || undefined,
          scriptJs: byoScript,
          modalHtml: byoModalHtml || undefined,
          modalCss: byoModalCss || undefined,
          projectId: projectId || null,
        }),
      });
      setBuilds((current) => [data.build, ...current]);
      setByoMessage(
        `Registered build #${data.build.id}. Pick it under "Inject compiled script" on the Clones desk — your modal and script ride along.`,
      );
    } catch (error) {
      setByoMessage(error instanceof Error ? error.message : "Registration failed.");
    } finally {
      setByoBusy(false);
    }
  }

  const writes = functions.filter((fn) => fn.kind !== "read");
  const reads = functions.filter((fn) => fn.kind === "read");
  const liveSrc = useMemo(() => {
    if (!packet) return "";
    return previewHtml(packet.htmlDoc, packet.scriptJs);
  }, [packet]);

  return (
    <main className="page">
      <div className="section-head" style={{ marginTop: 0 }}>
        <div>
          <p className="kicker">Step 01 · Universal transaction compiler</p>
          <h1 className="display">ABI → engine → modal → script.js</h1>
          <p className="lede">
            Paste the ABI you already have. Choose the dynamic transaction engine and the modal procedure. Compile a
            runtime packet that talks back to this desk through the Express-style API, Wagmi companion, and ethers 5.
          </p>
        </div>
        <div className="btn-row">
          <button className="btn ghost" type="button" onClick={() => loadSample("staking")}>
            Sample staking ABI
          </button>
          <button className="btn ghost" type="button" onClick={() => loadSample("swap")}>
            Sample swap ABI
          </button>
        </div>
      </div>

      <section className="studio">
        <div className="panel">
          <p className="label">Contract</p>
          <label className="field">
            <span>Name</span>
            <input value={contractName} onChange={(event) => setContractName(event.target.value)} />
          </label>
          <label className="field">
            <span>Address</span>
            <input className="mono" value={address} onChange={(event) => setAddress(event.target.value)} />
          </label>
          <label className="field">
            <span>Chain</span>
            <select value={chainId} onChange={(event) => setChainId(Number(event.target.value))}>
              {CHAINS.map((chain) => (
                <option key={chain.id} value={chain.id}>
                  {chain.name} · {chain.id}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Attach project</span>
            <select value={projectId} onChange={(event) => setProjectId(Number(event.target.value))}>
              <option value={0}>Unassigned</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>ABI JSON</span>
            <textarea
              className="mono"
              value={abiJson}
              onChange={(event) => {
                setAbiJson(event.target.value);
                void parseNow(event.target.value);
              }}
            />
          </label>
          {parseError ? <p className="err">{parseError}</p> : <p className="ok">{functions.length} functions parsed</p>}
        </div>

        <div className="panel">
          <p className="label">Functions to compile</p>
          <div className="fn-list">
            {writes.map((fn) => (
              <label className="fn write" key={fn.signature}>
                <input type="checkbox" checked={selected.includes(fn.name)} onChange={() => toggleFn(fn.name)} />
                <div>
                  <strong>{fn.name}</strong>
                  <div className="mono muted">{fn.signature}</div>
                </div>
                <button
                  className="btn tiny ghost"
                  type="button"
                  onClick={() => {
                    setModalType(fn.suggestedModal);
                    setEngine(fn.suggestedEngine);
                    const copy = defaultModalCopy(fn.suggestedModal, contractName);
                    setTitle(copy.title);
                    setSubtitle(copy.subtitle);
                  }}
                >
                  use {fn.suggestedModal}
                </button>
              </label>
            ))}
          </div>
          {reads.length > 0 && (
            <p className="muted" style={{ marginTop: 12 }}>
              Reads detected and available to the runtime: {reads.map((fn) => fn.name).join(", ")}
            </p>
          )}

          <div className="section-head">
            <p className="label">Compiled packet</p>
          </div>
          <div className="tabs">
            {(
              [
                ["live", "Live HTML"],
                ["script", "script.js"],
                ["html", "index.html"],
                ["wagmi", "wagmi module"],
              ] as const
            ).map(([id, label]) => (
              <button key={id} className={tab === id ? "tab on" : "tab"} type="button" onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </div>
          {!packet && <p className="muted">Compile to preview the boiler. The live tab runs the generated HTML + ethers 5 runtime.</p>}
          {packet && tab === "live" && (
            <div className="preview-frame">
              <iframe title="Compiled packet preview" srcDoc={liveSrc} />
            </div>
          )}
          {packet && tab === "script" && <pre className="code">{packet.scriptJs}</pre>}
          {packet && tab === "html" && <pre className="code">{packet.htmlDoc}</pre>}
          {packet && tab === "wagmi" && <pre className="code">{packet.wagmiModule}</pre>}
          {packet && (
            <div className="btn-row" style={{ marginTop: 12 }}>
              <button className="btn" type="button" onClick={() => downloadText("script.js", packet.scriptJs, "text/javascript")}>
                Download script.js
              </button>
              <button className="btn ghost" type="button" onClick={() => downloadText("index.html", packet.htmlDoc, "text/html")}>
                Download HTML
              </button>
              <button
                className="btn ghost"
                type="button"
                onClick={() => downloadText("wagmi-module.ts", packet.wagmiModule, "text/typescript")}
              >
                Download Wagmi module
              </button>
            </div>
          )}
        </div>

        <div className="panel">
          <p className="label">Dynamic engine</p>
          <label className="field">
            <span>Transaction engine</span>
            <select
              value={engine}
              onChange={(event) => setEngine(event.target.value)}
            >
              {ENGINES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <p className="muted">{ENGINES.find((item) => item.id === engine)?.summary}</p>

          <p className="label" style={{ marginTop: 16 }}>
            Modal procedure
          </p>
          <label className="field">
            <span>Modal type</span>
            <select
              value={modalType}
              onChange={(event) => {
                const next = event.target.value;
                setModalType(next);
                const copy = defaultModalCopy(next, contractName);
                setTitle(copy.title);
                setSubtitle(copy.subtitle);
                setConfirmLabel(copy.confirmLabel);
                setRiskCopy(copy.riskCopy);
              }}
            >
              {MODALS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <p className="muted">{MODALS.find((item) => item.id === modalType)?.procedures.join(" → ")}</p>

          <label className="field">
            <span>Modal title</span>
            <input value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label className="field">
            <span>Subtitle</span>
            <input value={subtitle} onChange={(event) => setSubtitle(event.target.value)} />
          </label>
          <label className="field">
            <span>Confirm label</span>
            <input value={confirmLabel} onChange={(event) => setConfirmLabel(event.target.value)} />
          </label>
          <label className="field">
            <span>Risk copy</span>
            <textarea value={riskCopy} onChange={(event) => setRiskCopy(event.target.value)} />
          </label>
          <label className="fn">
            <input type="checkbox" checked={showSimulation} onChange={(event) => setShowSimulation(event.target.checked)} />
            <span>Show simulation in modal</span>
          </label>
          <label className="fn">
            <input type="checkbox" checked={showGas} onChange={(event) => setShowGas(event.target.checked)} />
            <span>Show gas strip</span>
          </label>
          <button className="btn" type="button" style={{ width: "100%", marginTop: 14 }} onClick={() => void compile()} disabled={busy}>
            {busy ? "Compiling…" : "Compile script.js"}
          </button>
          {message ? <p className={message.startsWith("Compiled") ? "ok" : "err"}>{message}</p> : null}
        </div>
      </section>

      <div className="section-head">
        <div>
          <p className="kicker">Bring your own</p>
          <h2 className="display">Your modal + transaction script, integrated</h2>
          <p className="lede">
            Already wrote the modal and the transaction logic? Paste them here. The desk stores them as a build —
            your markup mounts in <span className="mono">#nexus-modal</span>, your script runs after{" "}
            <span className="mono">window.NEXUS</span> is set (call <span className="mono">NEXUS.log(type, payload)</span>{" "}
            to phone home). For wallet connect, either wire your own provider calls or reuse the built-in picker:{" "}
            <span className="mono">await NEXUS.connectWallet()</span> returns{" "}
            <span className="mono">{"{ provider, name, account }"}</span> — wrap it in{" "}
            <span className="mono">new ethers.providers.Web3Provider(provider)</span> (ethers v5 is injected
            automatically). Then inject it into any clone on the Clones desk.
          </p>
        </div>
      </div>
      <section className="split">
        <div className="panel">
          <label className="field">
            <span>Build name</span>
            <input value={byoName} onChange={(event) => setByoName(event.target.value)} placeholder="My claim flow" />
          </label>
          <label className="field">
            <span>Modal HTML (optional)</span>
            <textarea
              className="mono"
              value={byoModalHtml}
              onChange={(event) => setByoModalHtml(event.target.value)}
              placeholder={'<div class="my-modal">…buttons, inputs, summary…</div>'}
            />
          </label>
          <label className="field">
            <span>Modal CSS (optional)</span>
            <textarea
              className="mono"
              value={byoModalCss}
              onChange={(event) => setByoModalCss(event.target.value)}
              placeholder=".my-modal { position: fixed; … }"
            />
          </label>
        </div>
        <div className="panel">
          <label className="field">
            <span>Transaction script.js</span>
            <textarea
              className="mono"
              style={{ minHeight: 220 }}
              value={byoScript}
              onChange={(event) => setByoScript(event.target.value)}
              placeholder={
                "// your ethers / wagmi transaction logic\n" +
                "NEXUS.log('custom.boot', { ok: true });\n" +
                "document.getElementById('nexus-actions').innerHTML = '…';"
              }
            />
          </label>
          <button className="btn" type="button" onClick={() => void registerByo()} disabled={byoBusy || !byoScript.trim()}>
            {byoBusy ? "Registering…" : "Register as build"}
          </button>
          {byoMessage ? <p className={byoMessage.startsWith("Registered") ? "ok" : "err"}>{byoMessage}</p> : null}
        </div>
      </section>

      <div className="section-head">
        <div>
          <p className="kicker">Saved boilers</p>
          <h2 className="display">Compiled builds</h2>
        </div>
      </div>
      <section className="panel">
        <table className="table">
          <thead>
            <tr>
              <th>Build</th>
              <th>Engine</th>
              <th>Modal</th>
              <th>Functions</th>
            </tr>
          </thead>
          <tbody>
            {builds.map((build) => (
              <tr key={build.id}>
                <td>
                  #{build.id} {build.name}
                </td>
                <td className="mono">{build.engine}</td>
                <td>{build.modalType}</td>
                <td className="muted">{build.selectedFns.join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
