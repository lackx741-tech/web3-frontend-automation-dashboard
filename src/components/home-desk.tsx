"use client";

import Link from "next/link";
import { useState } from "react";
import { formatWhen, getJson, type DeskPayload, type Profile } from "@/lib/desk-types";

export function HomeDesk({ initial }: { initial: DeskPayload }) {
  const [data, setData] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Profile>(initial.profile);
  const [saving, setSaving] = useState(false);

  async function saveProfile() {
    setSaving(true);
    try {
      const result = await getJson<{ profile: Profile }>("/api/profile", {
        method: "PUT",
        body: JSON.stringify(draft),
      });
      setData((current) => ({ ...current, profile: result.profile }));
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  const profile = data.profile;

  return (
    <main className="page">
      <section className="hero">
        <div className="hero-copy">
          <p className="kicker">Resume · operator desk · three steps</p>
          <h1 className="display">{profile.name}</h1>
          <p className="serif" style={{ fontSize: 26, margin: "0 0 12px" }}>
            {profile.title}
          </p>
          <p className="lede">{profile.tagline}</p>
          <p className="lede" style={{ marginTop: 12 }}>
            {profile.bio}
          </p>
          <div className="meta-row" style={{ marginTop: 20 }}>
            <span className="chip cyan">{profile.availability}</span>
            <span className="chip">{profile.location}</span>
            <span className="chip">{profile.yearsExperience} yrs in the stack</span>
            <span className="chip">{profile.email}</span>
          </div>
          <div className="btn-row" style={{ marginTop: 22 }}>
            <Link className="btn" href="/studio">
              Open TX studio
            </Link>
            <Link className="btn ghost" href="/assistant">
              Technical assistant
            </Link>
            <button className="btn ghost" type="button" onClick={() => setEditing((value) => !value)}>
              {editing ? "Close resume edit" : "Edit resume"}
            </button>
          </div>
          <div className="steps">
            <article className="step">
              <b>01 · Compile</b>
              ABI in. Engine + modal selected. Script.js and HTML become the boiler you stop rewriting.
            </article>
            <article className="step">
              <b>02 · Assist</b>
              Inline-button bot clones the client frontend, remaps contracts, injects the runtime. No deploy.
            </article>
            <article className="step">
              <b>03 · Review</b>
              ZIP comes home. You read the diff. Then a send-back packet is queued for the client.
            </article>
          </div>
        </div>
        <aside className="panel hero-card">
          <img src="/images/portrait.jpg" alt="Julian Crowe" className="portrait" />
          <div>
            <p className="kicker">Specialties</p>
            <div className="chip-row">
              {profile.specialties.map((item) => (
                <span className="chip" key={item}>
                  {item}
                </span>
              ))}
            </div>
          </div>
        </aside>
      </section>

      {editing && (
        <section className="panel" style={{ marginTop: 16 }}>
          <div className="grid-2" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <label className="field">
              <span>Name</span>
              <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
            </label>
            <label className="field">
              <span>Title</span>
              <input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
            </label>
            <label className="field" style={{ gridColumn: "1 / -1" }}>
              <span>Tagline</span>
              <input value={draft.tagline} onChange={(event) => setDraft({ ...draft, tagline: event.target.value })} />
            </label>
            <label className="field" style={{ gridColumn: "1 / -1" }}>
              <span>Bio</span>
              <textarea value={draft.bio} onChange={(event) => setDraft({ ...draft, bio: event.target.value })} />
            </label>
            <label className="field">
              <span>Location</span>
              <input value={draft.location} onChange={(event) => setDraft({ ...draft, location: event.target.value })} />
            </label>
            <label className="field">
              <span>Availability</span>
              <input
                value={draft.availability}
                onChange={(event) => setDraft({ ...draft, availability: event.target.value })}
              />
            </label>
          </div>
          <button className="btn" type="button" onClick={() => void saveProfile()} disabled={saving}>
            {saving ? "Saving…" : "Save resume"}
          </button>
        </section>
      )}

      <div className="stats">
        <article className="stat">
          <strong>{data.stats.builds}</strong>
          <span>Compiled scripts</span>
        </article>
        <article className="stat">
          <strong>{data.stats.clones}</strong>
          <span>Frontend captures</span>
        </article>
        <article className="stat">
          <strong>{data.stats.awaiting}</strong>
          <span>ZIPs awaiting you</span>
        </article>
        <article className="stat">
          <strong>{data.stats.clients}</strong>
          <span>Intent-confirmed desks</span>
        </article>
      </div>

      <div className="section-head">
        <div>
          <p className="kicker">Claude skills</p>
          <h2 className="display">Reusable execution skills</h2>
        </div>
        <Link className="btn ghost" href="/library">
          Primitive library
        </Link>
      </div>
      <section className="skills">
        {data.skills.map((skill) => (
          <Link className="skill" key={skill.slug} href={skill.href}>
            <div className="top">
              <span className="status">{skill.status}</span>
              <span className="mono">{skill.category}</span>
            </div>
            <h3>{skill.name}</h3>
            <p>{skill.summary}</p>
            <div className="chip-row">
              {skill.primitives.slice(0, 4).map((item) => (
                <span className="chip cyan" key={item}>
                  {item}
                </span>
              ))}
            </div>
          </Link>
        ))}
      </section>

      <div className="principles" style={{ marginTop: 28 }}>
        <section className="panel">
          <p className="kicker">How the desk thinks</p>
          <h2 className="display" style={{ marginBottom: 12 }}>
            Principles
          </h2>
          {profile.principles.map((item) => (
            <p className="principle" key={item}>
              {item}
            </p>
          ))}
        </section>
        <section className="panel">
          <p className="kicker">Live engagements</p>
          <h2 className="display" style={{ marginBottom: 12 }}>
            After the sale
          </h2>
          {data.projects.map((project) => {
            const client = data.clients.find((item) => item.id === project.clientId);
            return (
              <article className="engage" key={project.id} style={{ marginBottom: 10 }}>
                <div className="top" style={{ display: "flex", justifyContent: "space-between" }}>
                  <strong>{project.name}</strong>
                  <span className="chip">{project.status}</span>
                </div>
                <p className="muted">
                  {client?.name} · {project.kind} · {project.chain}
                </p>
                <p className="muted">{project.notes}</p>
              </article>
            );
          })}
        </section>
      </div>

      <div className="section-head">
        <div>
          <p className="kicker">Activity</p>
          <h2 className="display">What already ran</h2>
        </div>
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
            {data.activity.map((item) => (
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
