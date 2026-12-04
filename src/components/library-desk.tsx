import Link from "next/link";
import { ENGINES, MODALS, PRIMITIVES, SKILL_SEED } from "@/lib/catalog";

export function LibraryDesk() {
  return (
    <main className="page">
      <div className="section-head" style={{ marginTop: 0 }}>
        <div>
          <p className="kicker">Library</p>
          <h1 className="display">Engines, modals, primitives</h1>
          <p className="lede">
            The stack you already work in — compiled as skills instead of rewritten by hand every engagement.
          </p>
        </div>
      </div>

      <div className="principles">
        <section className="panel">
          <img src="/images/forge.jpg" alt="" style={{ width: "100%", borderRadius: 2, marginBottom: 16 }} />
          <p className="kicker">Why this exists</p>
          <p className="serif" style={{ fontSize: 28, margin: "8px 0 12px" }}>
            The work is the same motion, over and over, after a confirmed sale.
          </p>
          <p className="lede">
            Implement the contract. Update the frontend from the first modal to the last claim. Staking, atomic swaps,
            EIP-712, Permit2, Multicall, intent approval, gasless paymasters, Wagmi V2, Rainbow, account abstraction,
            session modules. This library is the boiler.
          </p>
        </section>
        <section className="panel">
          <p className="kicker">Primitives</p>
          {PRIMITIVES.map((item) => (
            <article key={item.id} className="principle">
              <strong>{item.name}</strong>
              <div className="muted">{item.note}</div>
            </article>
          ))}
        </section>
      </div>

      <div className="section-head">
        <h2 className="display">Transaction engines</h2>
      </div>
      <section className="skills">
        {ENGINES.map((engine) => (
          <article className="skill" key={engine.id}>
            <div className="top">
              <span className="status">{engine.runtime}</span>
              <span className="mono">{engine.id}</span>
            </div>
            <h3>{engine.name}</h3>
            <p>{engine.summary}</p>
            <span className="chip">{engine.stack}</span>
          </article>
        ))}
      </section>

      <div className="section-head">
        <h2 className="display">Modal procedures</h2>
      </div>
      <section className="skills">
        {MODALS.map((modal) => (
          <article className="skill" key={modal.id}>
            <div className="top">
              <span className="status">procedure</span>
              <span className="mono">{modal.id}</span>
            </div>
            <h3>{modal.name}</h3>
            <p>{modal.summary}</p>
            <div className="chip-row">
              {modal.procedures.map((step) => (
                <span className="chip cyan" key={step}>
                  {step}
                </span>
              ))}
            </div>
          </article>
        ))}
      </section>

      <div className="section-head">
        <h2 className="display">Skill cards</h2>
      </div>
      <section className="skills">
        {SKILL_SEED.map((skill) => (
          <Link className="skill" key={skill.slug} href={skill.href}>
            <div className="top">
              <span className="status">{skill.status}</span>
              <span className="mono">{skill.category}</span>
            </div>
            <h3>{skill.name}</h3>
            <p>{skill.description}</p>
          </Link>
        ))}
      </section>
    </main>
  );
}
