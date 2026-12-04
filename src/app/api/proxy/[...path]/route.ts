import { cloneJobs } from "@/db/schema";
import { db } from "@/db";
import { ensureSeed } from "@/lib/seed";
import { errorJson } from "@/lib/http";

export const dynamic = "force-dynamic";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

const HOP_BY_HOP = new Set([
  "content-encoding",
  "transfer-encoding",
  "connection",
  "content-security-policy",
  "content-security-policy-report-only",
  "x-frame-options",
  "strict-transport-security",
]);

async function allowedHosts() {
  const rows = await db.select({ sourceUrl: cloneJobs.sourceUrl }).from(cloneJobs);
  const hosts = new Set<string>();
  for (const row of rows) {
    try {
      if (row.sourceUrl && /^https?:/i.test(row.sourceUrl)) {
        hosts.add(new URL(row.sourceUrl).host);
      }
    } catch {
      /* ignore malformed source urls */
    }
  }
  return hosts;
}

// Asset proxy for mirror pages. Module scripts and other CORS-fetched assets
// on a cloned site's origin are served through this route so the mirror can
// load them same-origin. The path layout /api/proxy/<host>/<path> lets
// relative imports inside bundles resolve under the proxy automatically.
// Not an open proxy: the target host must appear in a clone's source_url.
async function handler(request: Request, context: { params: Promise<{ path: string[] }> }) {
  await ensureSeed();

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS",
        "access-control-allow-headers": "*",
      },
    });
  }

  const { path } = await context.params;
  if (!path?.length || !path[0]) {
    return errorJson("Missing upstream path.", 400);
  }

  const target = `https://${path.join("/")}${new URL(request.url).search}`;
  let upstream: URL;
  try {
    upstream = new URL(target);
  } catch {
    return errorJson("Malformed upstream URL.", 400);
  }

  const hosts = await allowedHosts();
  if (!hosts.has(upstream.host)) {
    return errorJson(`Host ${upstream.host} is not a captured clone origin.`, 403);
  }

  const forward: RequestInit = {
    method: request.method,
    headers: {
      "user-agent": UA,
      accept: request.headers.get("accept") || "*/*",
      "content-type": request.headers.get("content-type") || "text/plain",
      referer: `${upstream.protocol}//${upstream.host}/`,
    },
    redirect: "follow",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    forward.body = request.body;
    // @ts-expect-error undici requires duplex for streamed bodies
    forward.duplex = "half";
  }

  let response: Response;
  try {
    response = await fetch(upstream.toString(), forward);
  } catch (error) {
    return errorJson(`Upstream fetch failed: ${error instanceof Error ? error.message : error}`, 502);
  }

  const headers = new Headers();
  response.headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key.toLowerCase())) headers.set(key, value);
  });
  headers.set("access-control-allow-origin", "*");
  headers.set("x-nexus-proxied", upstream.host);

  return new Response(response.body, { status: response.status, headers });
}

export {
  handler as GET,
  handler as POST,
  handler as PUT,
  handler as PATCH,
  handler as DELETE,
  handler as HEAD,
  handler as OPTIONS,
};
