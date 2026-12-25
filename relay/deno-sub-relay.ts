/**
 * NULLGATE Russia-Unblocked Edge Subscription & Portal Relay (Deno Deploy — $0/month)
 *
 * Why this exists:
 *   Russian TSPU throttles/drops TLS handshakes to Cloudflare's default `*.pages.dev`
 *   domain on MTS, MGTS, Dom.ru, and Rostelecom, causing Happ to show "Request timed out"
 *   whenever a user refreshes their subscription without an active VPN.
 *
 *   Deno Deploy (`*.deno.dev`) passes 5/5 Russian consumer ISPs at ~200ms with zero ECH block.
 *   Deploy this single file in 30 seconds at https://dash.deno.com (Sign in with GitHub ->
 *   Select `12azaiziaislam-code/NULLGATE` -> Entrypoint: `relay/deno-sub-relay.ts`), then
 *   paste the resulting `https://<name>.deno.dev` URL into NULLGATE Admin -> Store Settings!
 */

const UPSTREAM_ORIGIN = Deno.env.get("UPSTREAM_ORIGIN") || "https://nullgate.pages.dev";

const FORWARDED_RESP_HEADERS = [
  "content-type",
  "cache-control",
  "profile-title",
  "profile-update-interval",
  "hide-settings",
  "subscription-userinfo",
  "sub-expire",
  "sub-expire-button-link",
  "fallback-url",
  "new-url",
  "announce",
  "announce-url",
  "support-url",
  "profile-web-page-url",
  "content-disposition",
  "set-cookie",
];

Deno.serve(async (req: Request): Promise<Response> => {
  const incomingUrl = new URL(req.url);

  if (incomingUrl.pathname === "/relay-health") {
    return new Response(
      JSON.stringify({ ok: true, relay: "nullgate-deno-edge", upstream: UPSTREAM_ORIGIN }),
      {
        status: 200,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
        },
      }
    );
  }

  // Allow short `/sub/<token>` alias as well as `/api/sub/<token>` and full site passthrough
  let upstreamPath = incomingUrl.pathname;
  if (upstreamPath.startsWith("/sub/")) {
    upstreamPath = `/api${upstreamPath}`;
  }

  const targetUrl = `${UPSTREAM_ORIGIN}${upstreamPath}${incomingUrl.search}`;

  const reqHeaders = new Headers();
  for (const h of ["accept", "accept-language", "content-type", "cookie", "authorization"]) {
    const val = req.headers.get(h);
    if (val) reqHeaders.set(h, val);
  }
  reqHeaders.set("user-agent", req.headers.get("user-agent") || "Happ/2.0 (NULLGATE-Relay)");

  try {
    const upstreamResp = await fetch(targetUrl, {
      method: req.method,
      headers: reqHeaders,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : req.body,
      redirect: "manual",
    });

    const outHeaders = new Headers();
    for (const h of FORWARDED_RESP_HEADERS) {
      const val = upstreamResp.headers.get(h);
      if (val !== null) outHeaders.set(h, val);
    }
    const location = upstreamResp.headers.get("location");
    if (location) {
      outHeaders.set("location", location.replace(UPSTREAM_ORIGIN, incomingUrl.origin));
    }
    outHeaders.set("x-nullgate-relay", "deno-edge");

    return new Response(upstreamResp.body, {
      status: upstreamResp.status,
      headers: outHeaders,
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: "Upstream relay failed", detail: String(err) }),
      {
        status: 502,
        headers: { "content-type": "application/json; charset=utf-8" },
      }
    );
  }
});
