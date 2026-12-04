"use client";

import { useRef, useState } from "react";

// Pulls the generated runtime out of the forge. First try the DOM (scan
// textareas, then pre/code). If the build only exists in memory, fall back to
// the blob path: hook URL.createObjectURL, click the card's Download button
// while anchor clicks are swallowed, and read the captured Blob.
//
// Markers: DOM output is identified by the "Nexus Forge Runtime" banner only
// — the forge's own UI mentions "nx-connect" in preview labels, so loose
// markers would false-positive there. The blob path is safe to validate
// loosely because a Download blob IS the compiled script by definition, and
// "Minify output" strips the banner.
const DOM_MARKER = "Nexus Forge Runtime";
const RUNTIME_MARKERS = [DOM_MARKER, '"nexus:', "nx-connect", "nx-overlay"];

function scrapeDom(doc: Document) {
  for (const area of Array.from(doc.querySelectorAll("textarea"))) {
    if (area.value?.includes(DOM_MARKER)) return area.value;
  }
  for (const el of Array.from(doc.querySelectorAll("pre, code"))) {
    const text = el.textContent ?? "";
    if (text.includes(DOM_MARKER)) return text;
  }
  return null;
}

function looksLikeForgeRuntime(text: string) {
  return RUNTIME_MARKERS.some((m) => text.includes(m));
}

async function captureDownload(frame: Window, doc: Document) {
  const win = frame as Window & typeof globalThis;
  const button = Array.from(doc.querySelectorAll("button")).find((b) =>
    /download/i.test(b.textContent ?? ""),
  );
  if (!button) return null;

  const blobs: Blob[] = [];
  const createUrl = win.URL.createObjectURL.bind(win.URL);
  const anchorClick = win.HTMLAnchorElement.prototype.click;
  win.URL.createObjectURL = (blob: Blob | MediaSource) => {
    blobs.push(blob as Blob); // iframe-realm Blob — instanceof checks would fail
    return createUrl(blob);
  };
  win.HTMLAnchorElement.prototype.click = function () {
    // Swallow so nothing lands in ~/Downloads — we only want the Blob.
  };
  try {
    button.click();
  } finally {
    win.URL.createObjectURL = createUrl;
    win.HTMLAnchorElement.prototype.click = anchorClick;
  }
  const blob = blobs.find((b) => b.type?.includes("javascript")) ?? blobs.find((b) => typeof b.text === "function");
  return blob ? blob.text() : null;
}

export function ForgeDesk() {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState<{ kind: "idle" | "ok" | "err"; text: string }>({ kind: "idle", text: "" });
  const [busy, setBusy] = useState(false);

  async function pushToBuilds() {
    const win = frameRef.current?.contentWindow;
    const doc = win?.document;
    if (!win || !doc) {
      setStatus({ kind: "err", text: "forge is still loading — try again in a second" });
      return;
    }
    const script = scrapeDom(doc) ?? (await captureDownload(win, doc));
    if (!script || !looksLikeForgeRuntime(script)) {
      setStatus({ kind: "err", text: "no compiled runtime found — run compile inside the forge first" });
      return;
    }
    const appName = script.match(/app:\s*"([^"]*)"/)?.[1];
    const name = appName ? `Forge runtime · ${appName}` : `Forge runtime · ${new Date().toISOString().slice(0, 16)}`;

    setBusy(true);
    try {
      const res = await fetch("/api/builds", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, scriptJs: script }),
      });
      const body = await res.json();
      if (!res.ok) {
        setStatus({ kind: "err", text: body?.error ?? `build register failed (${res.status})` });
        return;
      }
      setStatus({
        kind: "ok",
        text: `registered as build #${body.build.id} (${script.length} bytes) — pick it under "inject compiled script" on /clones`,
      });
    } catch {
      setStatus({ kind: "err", text: "could not reach /api/builds" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page forge-page">
      <p className="kicker">Step 00 · Forge runtime compiler</p>
      <div className="forge-bar">
        <p className="muted">
          Design the connect modal + tx strategy below, compile, then push the generated{" "}
          <code>nexus-runtime.min.js</code> straight into the builds table — injectable into any clone.
        </p>
        <div className="btn-row">
          <button className="btn cyan" type="button" onClick={pushToBuilds} disabled={busy}>
            {busy ? "Registering…" : "Push runtime to builds"}
          </button>
          <a className="btn ghost" href="/forge/index.html" target="_blank" rel="noreferrer">
            Open full screen
          </a>
        </div>
      </div>
      {status.text && <p className={status.kind === "ok" ? "ok" : "err"}>{status.text}</p>}
      <div className="preview-frame forge-frame">
        <iframe ref={frameRef} src="/forge/index.html" title="NEXUS FORGE — compile runtime studio" />
      </div>
    </div>
  );
}
