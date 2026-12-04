"use client";

import { useEffect, useState } from "react";
import { formatWhen, getJson, previewHtml, type ReviewRecord } from "@/lib/desk-types";

type ReviewDetail = {
  review: ReviewRecord;
  clone: {
    id: number;
    sourceHtml: string;
    patchedHtml: string;
    addressMap: Record<string, string>;
    summary: { title: string; replacements: { from: string; to: string; hits: number }[] };
  } | null;
  build: {
    id: number;
    name: string;
    engine: string;
    modalType: string;
    selectedFns: string[];
    scriptJs: string;
    htmlDoc: string;
  } | null;
};

export function ReviewDesk() {
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [detail, setDetail] = useState<ReviewDetail | null>(null);
  const [notes, setNotes] = useState("");
  const [destination, setDestination] = useState("Client send-back");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"diff" | "live" | "script">("diff");

  async function loadList() {
    const data = await getJson<{ reviews: ReviewRecord[] }>("/api/reviews");
    setReviews(data.reviews);
    if (!activeId && data.reviews[0]) setActiveId(data.reviews[0].id);
  }

  async function loadDetail(id: number) {
    const data = await getJson<ReviewDetail>(`/api/reviews/${id}`);
    setDetail(data);
    setNotes(data.review.reviewNotes || "");
  }

  useEffect(() => {
    void loadList();
  }, []);

  useEffect(() => {
    if (activeId) void loadDetail(activeId);
  }, [activeId]);

  async function markReviewed() {
    if (!activeId) return;
    setBusy(true);
    try {
      const data = await getJson<{ review: ReviewRecord }>(`/api/reviews/${activeId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "reviewed", reviewNotes: notes }),
      });
      setReviews((current) => current.map((item) => (item.id === data.review.id ? data.review : item)));
      setDetail((current) => (current ? { ...current, review: data.review } : current));
      setMessage("Marked reviewed. You may now queue the send-back packet.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update review.");
    } finally {
      setBusy(false);
    }
  }

  async function queueRedeploy() {
    if (!activeId) return;
    setBusy(true);
    try {
      const data = await getJson<{ job: { id: number } }>("/api/redeploy", {
        method: "POST",
        body: JSON.stringify({ reviewId: activeId, destination, notes }),
      });
      setMessage(`Send-back packet #${data.job.id} is ready. Still not a live deploy — you hand it to the client.`);
      await loadList();
      await loadDetail(activeId);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not queue packet.");
    } finally {
      setBusy(false);
    }
  }

  const live = detail?.clone
    ? detail.build
      ? previewHtml(detail.clone.patchedHtml, detail.build.scriptJs)
      : detail.clone.patchedHtml
    : detail?.build
      ? previewHtml(detail.build.htmlDoc, detail.build.scriptJs)
      : "";

  return (
    <main className="page">
      <div className="section-head" style={{ marginTop: 0 }}>
        <div>
          <p className="kicker">Step 03 · ZIP review gate</p>
          <h1 className="display">It comes home first.</h1>
          <p className="lede">
            Read original vs patched, scan the address map, run the compiled modal in a sandbox, then queue a send-back.
            The assistant never pushes production.
          </p>
        </div>
      </div>

      <section className="split">
        <div className="panel">
          <img src="/images/pipeline.jpg" alt="" style={{ width: "100%", borderRadius: 2, marginBottom: 16, maxHeight: 180, objectFit: "cover" }} />
          <table className="table">
            <thead>
              <tr>
                <th>Packet</th>
                <th>Status</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {reviews.map((review) => (
                <tr key={review.id} onClick={() => setActiveId(review.id)} style={{ cursor: "pointer" }}>
                  <td>
                    #{review.id} {review.title}
                  </td>
                  <td>
                    <span className="chip">{review.status}</span>
                  </td>
                  <td className="mono">{formatWhen(review.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="panel">
          {!detail && <p className="muted">Select a packet.</p>}
          {detail && (
            <>
              <p className="kicker">{detail.review.status}</p>
              <h2 className="display">{detail.review.title}</h2>
              <p className="lede">{detail.review.summary}</p>
              {detail.build && (
                <p className="muted">
                  Build #{detail.build.id} · {detail.build.engine} · {detail.build.modalType} ·{" "}
                  {detail.build.selectedFns.join(", ")}
                </p>
              )}
              {detail.clone?.summary.replacements.length ? (
                <div style={{ margin: "12px 0" }}>
                  {detail.clone.summary.replacements.map((item) => (
                    <p className="mono" key={item.from}>
                      {item.from} → {item.to} ({item.hits})
                    </p>
                  ))}
                </div>
              ) : null}

              <div className="tabs">
                <button className={tab === "diff" ? "tab on" : "tab"} type="button" onClick={() => setTab("diff")}>
                  Diff
                </button>
                <button className={tab === "live" ? "tab on" : "tab"} type="button" onClick={() => setTab("live")}>
                  Sandbox
                </button>
                <button className={tab === "script" ? "tab on" : "tab"} type="button" onClick={() => setTab("script")}>
                  script.js
                </button>
              </div>

              {tab === "diff" && (
                <div className="diff">
                  <pre className="code">{detail.clone?.sourceHtml.slice(0, 2200) || "No original HTML"}</pre>
                  <pre className="code">{detail.clone?.patchedHtml.slice(0, 2200) || detail.build?.htmlDoc.slice(0, 2200)}</pre>
                </div>
              )}
              {tab === "live" && (
                <div className="preview-frame">
                  <iframe title="Review sandbox" srcDoc={live} />
                </div>
              )}
              {tab === "script" && <pre className="code">{detail.build?.scriptJs || "No compiled script in this packet."}</pre>}

              <label className="field" style={{ marginTop: 14 }}>
                <span>Operator notes</span>
                <textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
              </label>
              <label className="field">
                <span>Send-back destination</span>
                <input value={destination} onChange={(event) => setDestination(event.target.value)} />
              </label>
              <div className="btn-row">
                <a className="btn ghost" href={`/api/reviews/${detail.review.id}/zip`}>
                  Download ZIP
                </a>
                <button className="btn" type="button" disabled={busy} onClick={() => void markReviewed()}>
                  Mark reviewed
                </button>
                <button className="btn cyan" type="button" disabled={busy} onClick={() => void queueRedeploy()}>
                  Queue send-back
                </button>
              </div>
              {message ? <p className={message.toLowerCase().includes("could") ? "err" : "ok"}>{message}</p> : null}
            </>
          )}
        </div>
      </section>
    </main>
  );
}
