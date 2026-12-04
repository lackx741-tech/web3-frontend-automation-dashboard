// NEXUS mirror service worker.
//
// Controls only /api/clones/*/mirror pages (registered with that scope).
// For each controlled page it looks up the clone's source origin via
// /api/mirror-map, then:
//   1. Requests destined for that origin are rewritten through
//      /api/proxy/<host>/<path> — this fixes CORS-blocked module chunks,
//      dynamic import() URLs resolved against document.baseURI, and the
//      site's own same-origin API calls.
//   2. Same-origin requests that 404 are retried against the clone origin —
//      covers absolute-path asset references like /assets/x.js.
//   3. Everything else (the desk's own /api/*, third-party CDNs) passes
//      through untouched.

const MAP_URL = "/api/mirror-map";
let mapPromise = null;
const clientOrigins = {};

function loadMap() {
  if (!mapPromise) {
    mapPromise = fetch(MAP_URL)
      .then(function (r) { return r.json(); })
      .catch(function () { return {}; });
  }
  return mapPromise;
}

self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (event) {
  event.waitUntil(self.clients.claim());
});

// A mirror page's clone id shows up either in /api/clones/<id>/mirror (before
// the history rewrite) or in the ?nxclone=<id> marker (after it). Resolved
// origins are cached per clientId so SPA navigations that drop the marker
// don't lose proxy coverage mid-session.
function cloneOriginFor(event) {
  if (event.clientId && clientOrigins[event.clientId]) {
    return Promise.resolve(clientOrigins[event.clientId]);
  }
  return Promise.resolve(event.clientId ? self.clients.get(event.clientId) : null)
    .then(function (client) {
      var pageUrl = (client && client.url) || event.request.referrer || "";
      var match =
        pageUrl.match(/\/api\/clones\/(\d+)\/mirror/) ||
        pageUrl.match(/[?&]nxclone=(\d+)/);
      if (!match) return null;
      return loadMap().then(function (map) {
        var origin = map[match[1]] || null;
        if (origin && event.clientId) clientOrigins[event.clientId] = origin;
        return origin;
      });
    })
    .catch(function () { return null; });
}

function proxyRequest(request, url, upstreamOrigin) {
  var proxied =
    self.location.origin +
    "/api/proxy/" + upstreamOrigin.host + url.pathname + url.search;
  var init = {
    method: request.method,
    headers: request.headers,
    redirect: "follow",
    credentials: "omit",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
    init.duplex = "half";
  }
  return fetch(new Request(proxied, init));
}

self.addEventListener("fetch", function (event) {
  var url;
  try {
    url = new URL(event.request.url);
  } catch (e) {
    return;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  // The desk's own API stays local — never proxy runtime phone-home etc.
  if (url.origin === self.location.origin && url.pathname.indexOf("/api/") === 0) {
    return;
  }

  event.respondWith(
    cloneOriginFor(event).then(function (originUrl) {
      var request = event.request;
      if (!originUrl) return fetch(request);
      var origin;
      try {
        origin = new URL(originUrl);
      } catch (e) {
        return fetch(request);
      }

      // Straight cross-origin hits on the cloned site → proxy them.
      if (url.host === origin.host) {
        return proxyRequest(request, url, origin);
      }

      // Same-origin requests: desk assets pass through; on 404 retry as a
      // clone-origin asset (absolute /assets/… imports land here).
      if (url.origin === self.location.origin) {
        return fetch(request).then(function (res) {
          if (res.status === 404) {
            return proxyRequest(request, url, origin);
          }
          return res;
        });
      }

      return fetch(request);
    })
  );
});
