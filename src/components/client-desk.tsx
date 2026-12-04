"use client";

import { useEffect, useState } from "react";
import { getJson, type ClientRecord, type ProjectRecord } from "@/lib/desk-types";

export function ClientDesk() {
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [name, setName] = useState("");
  const [sector, setSector] = useState("DeFi");
  const [stage, setStage] = useState("post-presale");
  const [notes, setNotes] = useState("");
  const [projectName, setProjectName] = useState("");
  const [projectKind, setProjectKind] = useState("staking");
  const [projectChain, setProjectChain] = useState("Ethereum");
  const [clientId, setClientId] = useState(0);
  const [message, setMessage] = useState("");

  async function refresh() {
    const [clientData, projectData] = await Promise.all([
      getJson<{ clients: ClientRecord[] }>("/api/clients"),
      getJson<{ projects: ProjectRecord[] }>("/api/projects"),
    ]);
    setClients(clientData.clients);
    setProjects(projectData.projects);
    if (!clientId && clientData.clients[0]) setClientId(clientData.clients[0].id);
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function addClient() {
    const data = await getJson<{ client: ClientRecord }>("/api/clients", {
      method: "POST",
      body: JSON.stringify({ name, sector, stage, notes }),
    });
    setClients((current) => [data.client, ...current]);
    setName("");
    setNotes("");
    setMessage(`${data.client.name} added with intent confirmed.`);
  }

  async function addProject() {
    if (!clientId) return;
    const data = await getJson<{ project: ProjectRecord }>("/api/projects", {
      method: "POST",
      body: JSON.stringify({
        clientId,
        name: projectName,
        kind: projectKind,
        chain: projectChain,
        status: "compile",
      }),
    });
    setProjects((current) => [data.project, ...current]);
    setProjectName("");
    setMessage(`${data.project.name} opened.`);
  }

  return (
    <main className="page">
      <div className="section-head" style={{ marginTop: 0 }}>
        <div>
          <p className="kicker">Engagements</p>
          <h1 className="display">Clients after the sale</h1>
          <p className="lede">
            Presale, staking, swap, and migration desks. Intent is a precondition — this list is execution inventory, not
            a pitch pipeline.
          </p>
        </div>
      </div>

      <section className="split">
        <div className="panel">
          <p className="label">New client</p>
          <label className="field">
            <span>Name</span>
            <input value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="field">
            <span>Sector</span>
            <input value={sector} onChange={(event) => setSector(event.target.value)} />
          </label>
          <label className="field">
            <span>Stage</span>
            <select value={stage} onChange={(event) => setStage(event.target.value)}>
              <option value="presale">Presale</option>
              <option value="post-presale">Post-presale</option>
              <option value="live">Live</option>
              <option value="migration">Migration</option>
            </select>
          </label>
          <label className="field">
            <span>Notes</span>
            <textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
          </label>
          <button className="btn" type="button" onClick={() => void addClient()} disabled={!name.trim()}>
            Add client
          </button>

          <p className="label" style={{ marginTop: 22 }}>
            New project
          </p>
          <label className="field">
            <span>Client</span>
            <select value={clientId} onChange={(event) => setClientId(Number(event.target.value))}>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Project</span>
            <input value={projectName} onChange={(event) => setProjectName(event.target.value)} />
          </label>
          <label className="field">
            <span>Kind</span>
            <select value={projectKind} onChange={(event) => setProjectKind(event.target.value)}>
              <option value="staking">Staking</option>
              <option value="swap">Atomic swap</option>
              <option value="presale-migrate">Presale migration</option>
              <option value="dapp-rebuild">Dapp rebuild</option>
            </select>
          </label>
          <label className="field">
            <span>Chain</span>
            <input value={projectChain} onChange={(event) => setProjectChain(event.target.value)} />
          </label>
          <button className="btn ghost" type="button" onClick={() => void addProject()} disabled={!projectName.trim()}>
            Open project
          </button>
          {message ? <p className="ok">{message}</p> : null}
        </div>

        <div className="panel">
          {clients.map((client) => (
            <article key={client.id} className="engage" style={{ marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <div>
                  <h2 className="display" style={{ fontSize: 28 }}>
                    {client.name}
                  </h2>
                  <p className="muted">
                    {client.sector} · {client.stage}
                  </p>
                </div>
                <span className="chip cyan">intent {client.intentStatus}</span>
              </div>
              <p className="muted">{client.notes}</p>
              {projects
                .filter((project) => project.clientId === client.id)
                .map((project) => (
                  <p key={project.id} className="principle">
                    {project.name} · {project.kind} · {project.chain} · {project.status}
                  </p>
                ))}
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
