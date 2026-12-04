"use client";

import { useEffect, useRef, useState } from "react";
import { getJson, type ChatMessage } from "@/lib/desk-types";

type AssistantResponse = {
  conversation: { id: number; title: string };
  messages: ChatMessage[];
};

export function AssistantDesk() {
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void getJson<AssistantResponse>("/api/assistant").then((data) => {
      setConversationId(data.conversation.id);
      setMessages(data.messages);
    });
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send(action?: string, payload?: Record<string, string | number | boolean | null>) {
    if (busy) return;
    setBusy(true);
    try {
      const data = await getJson<AssistantResponse>("/api/assistant", {
        method: "POST",
        body: JSON.stringify({
          conversationId,
          message: action ? undefined : draft,
          action,
          payload,
        }),
      });
      setConversationId(data.conversation.id);
      setMessages(data.messages);
      if (!action) setDraft("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <div className="split">
        <section className="panel chat">
          <div>
            <p className="kicker">Step 02 · Technical assistant</p>
            <h1 className="display">Inline-button bot</h1>
            <p className="lede">
              Wired to the execution dashboard via API. It clones authorized client frontends, remaps contracts, injects
              the compiled script, and packages a ZIP. It will not deploy.
            </p>
          </div>
          <div style={{ flex: 1, overflow: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
            {messages.map((message) => (
              <article key={message.id} className={`bubble ${message.role}`}>
                {message.content}
                {message.role === "assistant" && message.buttons?.length ? (
                  <div className="inline-btns">
                    {message.buttons.map((button) => (
                      <button
                        key={button.id}
                        type="button"
                        disabled={busy}
                        onClick={() => void send(button.action, button.payload)}
                      >
                        {button.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </article>
            ))}
            <div ref={endRef} />
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (draft.trim()) void send();
            }}
          >
            <label className="field">
              <span>Message the desk</span>
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="clone sample, package zip, explain Permit2, review queue…"
              />
            </label>
            <button className="btn" type="submit" disabled={busy || !draft.trim()}>
              {busy ? "Working…" : "Send"}
            </button>
          </form>
        </section>
        <aside className="panel">
          <img src="/images/assistant.jpg" alt="" style={{ width: "100%", borderRadius: 2, marginBottom: 16 }} />
          <p className="kicker">What the bot is allowed to do</p>
          <p className="principle">Talk to /api/generate, /api/clones, /api/reviews.</p>
          <p className="principle">Clone a site or the Helios sample and remap addresses.</p>
          <p className="principle">Inject the latest script.js into the patched HTML.</p>
          <p className="principle">Ship a ZIP home. You review. Then a send-back packet is queued.</p>
          <p className="principle">Never push live. Never skip the review gate.</p>
          <div className="btn-row" style={{ marginTop: 16 }}>
            <a className="btn" href="/clones">
              Open clone desk
            </a>
            <a className="btn ghost" href="/reviews">
              Open reviews
            </a>
          </div>
        </aside>
      </div>
    </main>
  );
}
