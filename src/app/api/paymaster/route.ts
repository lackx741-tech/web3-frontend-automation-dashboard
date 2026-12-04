import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

// ERC-7677 paymaster proxy — the "backend pays gas" half of the gasless flow.
// Injected scripts call wallet_sendCalls with capabilities.paymasterService.url
// pointing here; the wallet calls the pm_* methods and this route forwards the
// raw JSON-RPC body to the configured upstream (Pimlico / Alchemy Gas Manager /
// Coinbase paymaster). Gas is billed to that provider account; the API key
// stays server-side.
//
//   PAYMASTER_UPSTREAM_URL — upstream paymaster JSON-RPC endpoint (required)
export async function GET() {
  return json({
    mode: process.env.PAYMASTER_UPSTREAM_URL ? "upstream-proxy" : "unconfigured",
    hint: process.env.PAYMASTER_UPSTREAM_URL
      ? null
      : "Set PAYMASTER_UPSTREAM_URL to a paymaster RPC (Pimlico, Alchemy Gas Manager, Coinbase paymaster) — pm_* calls are proxied through.",
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error — expected JSON-RPC body." } },
      400,
    );
  }

  const upstream = process.env.PAYMASTER_UPSTREAM_URL;
  if (!upstream) {
    const id = (body as { id?: unknown })?.id ?? null;
    return json(
      {
        jsonrpc: "2.0",
        id,
        error: { code: -32603, message: "Paymaster unconfigured — set PAYMASTER_UPSTREAM_URL." },
      },
      400,
    );
  }

  const res = await fetch(upstream, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!res) {
    const id = (body as { id?: unknown })?.id ?? null;
    return json(
      { jsonrpc: "2.0", id, error: { code: -32603, message: "Upstream paymaster unreachable." } },
      502,
    );
  }
  return new Response(await res.text(), {
    status: res.status,
    headers: { "content-type": "application/json" },
  });
}
