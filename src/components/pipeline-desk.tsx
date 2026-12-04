"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatWhen, getJson, type ActivityRecord, type DeskPayload } from "@/lib/desk-types";

const COLUMNS = [
  { id: "compile", title: "01 Compile", href: "/studio", copy: "ABI, engine, modal, script.js" },
  { id: "clone", title: "02 Clone", href: "/clones", copy: "Capture frontend, remap, inject" },
  { id: "review", title: "03 Review", href: "/reviews", copy: "ZIP home, then send-back packet" },
];

export function PipelineDesk() {
  const [data, setData] = useState<DeskPayload | null>(null);

  useEffect(() => {
    void getJson<DeskPayload>("/api/bootstrap").then(setData);
  }, []);

  if (!data) {
    return (
      <main className="page">
        <p className="muted">Loading pipeline…</p>
      </main>
    );
  }

  const cards = {
    compile: data.projects.filter((item) => item.status === "compile").concat(
      data.builds.slice(0, 4).map((build) => ({
        id: 1000 + build.id,
        clientId: 0,
        name: build.name,
        kind: build.engine,
        status: "compile",
        chain: build.modalType,
        sourceUrl: null,
        notes: build.selectedFns.join(", "),
        createdAt: build.createdAt,
      })),
    ),
    clone: data.clones.map((job) => ({
      id: job.id,
      clientId: job.clientId || 0,
      name: job.sourceUrl || `Clone #${job.id}`,
      kind: "clone",
      status: job.status,
      chain: Object.keys(job.addressMap).length ? "mapped" : "raw",
      sourceUrl: job.sourceUrl,
      notes: job.notes,
      createdAt: job.createdAt,
    })),
    review: data.reviews.map((review) => ({
      id: review.id,
      clientId: 0,
      name: review.title,
      kind: "zip",
      status: review.status,
      chain: "review-gate",
      sourceUrl: null,
      notes: review.summary,
      createdAt: review.createdAt,
    })),
  };

  return (
    <main className="page">
      <div className="section-head" style={{ marginTop: 0 }}>
        <div>
          <p className="kicker">Three steps</p>
          <h1 className="display">Compile. Assist. Review.</h1>
          <p className="lede">
            Every engagement walks the same rail so you stop rebuilding blockchain primitives by hand.
          </p>
        </div>
      </div>

      <section className="skills">
        {COLUMNS.map((column) => (
          <article className="skill" key={column.id}>
            <div className="top">
              <span className="status">{column.title}</span>
              <Link className="chip cyan" href={column.href}>
                open
              </Link>
            </div>
            <h3>{column.copy}</h3>
            <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
              {cards[column.id as keyof typeof cards].slice(0, 6).map((card) => (
                <div className="engage" key={`${column.id}-${card.id}`}>
                  <strong>{card.name}</strong>
                  <div className="muted">
                    {card.kind} · {card.status} · {card.chain}
                  </div>
                </div>
              ))}
            </div>
          </article>
        ))}
      </section>

      <div className="section-head">
        <h2 className="display">Recent motion</h2>
      </div>
      <section className="panel">
        <table className="table">
          <thead>
            <tr>
              <th>When</th>
              <th>Kind</th>
              <th>Event</th>
            </tr>
          </thead>
          <tbody>
            {data.activity.map((item: ActivityRecord) => (
              <tr key={item.id}>
                <td className="mono">{formatWhen(item.createdAt)}</td>
                <td>{item.kind}</td>
                <td>
                  {item.title}
                  {item.detail ? <div className="muted">{item.detail}</div> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
