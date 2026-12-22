// PELAGIA: Cloudflare Worker (сайт + админ панел + API)
import { json, fail } from "./util.js";
import { catalog, createOrder, submitForm, chatMessage, chatBot, chatPoll } from "./public-api.js";
import { handleAdmin } from "./admin-api.js";
import { productPage, pageOverride, sitemap, notFound } from "./seo.js";

const SECURITY = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
  "Permissions-Policy": "camera=(), geolocation=(), microphone=(self)",
};

function withHeaders(res, extra = {}) {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries({ ...SECURITY, ...extra })) r.headers.set(k, v);
  return r;
}

async function image(env, request, key) {
  if (!/^[A-Za-z0-9/_.-]{3,120}$/.test(key) || key.includes("..")) return new Response("Not found", { status: 404 });
  const obj = await env.IMAGES.get(key);
  if (!obj) return new Response("Not found", { status: 404 });
  const etag = obj.httpEtag;
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: { ETag: etag } });
  const h = new Headers(); obj.writeHttpMetadata(h);
  h.set("ETag", etag); h.set("Cache-Control", "public, max-age=31536000, immutable");
  return new Response(obj.body, { headers: h });
}

async function route(request, env) {
  const url = new URL(request.url);
  let path = url.pathname;

  if (path.startsWith("/api/")) {
    // публичните POST заявки идват само от самия сайт
    const origin = request.headers.get("origin");
    if (request.method !== "GET" && origin && origin !== url.origin) return fail("origin", 403);
    if (path.startsWith("/api/admin")) return handleAdmin(request, env, url);
    const m = request.method;
    if (path === "/api/catalog" && m === "GET") return catalog(env, url);
    if (path === "/api/orders" && m === "POST") return createOrder(env, request);
    if (path === "/api/forms" && m === "POST") return submitForm(env, request);
    if (path === "/api/chat/message" && m === "POST") return chatMessage(env, request);
    if (path === "/api/chat/bot" && m === "POST") return chatBot(env, request);
    if (path === "/api/chat/poll" && m === "GET") return chatPoll(env, url);
    if (path === "/api/health") return json({ ok: true });
    return fail("notfound", 404);
  }
  if (path.startsWith("/img/")) return image(env, request, decodeURIComponent(path.slice(5)));
  if (path === "/sitemap.xml") return sitemap(env, url);

  if (path === "/admin") return Response.redirect(url.origin + "/admin/", 301);
  if (path === "/en" || path === "/en/" || path === "/bg" || path === "/bg/") return Response.redirect(`${url.origin}/${path.slice(1, 3)}/index.html`, 301);
  if (path.endsWith("/")) path += "index.html";

  const pm = path.match(/^\/(en|bg)\/product-(\d+)(?:-[^/]*)?\.html$/);
  if (pm) return productPage(env, request, url, pm[1], Number(pm[2]), path.split("/").pop());
  const tm = path.match(/^\/(en|bg)\/([a-z0-9-]+)\.html$/);
  if (tm) { const r = await pageOverride(env, request, url, tm[1], tm[2]); if (r) return r; }

  const res = await env.ASSETS.fetch(new Request(new URL(path, url.origin), request));
  if (res.status === 404) return notFound(env, request);
  if (path.startsWith("/admin/")) return withHeaders(res, { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "no-store" });
  return res;
}

export default {
  async fetch(request, env) {
    try {
      return withHeaders(await route(request, env));
    } catch (e) {
      console.error("worker error", (e && e.stack) || e);
      return withHeaders(json({ ok: false, error: "server" }, 500));
    }
  },
};
