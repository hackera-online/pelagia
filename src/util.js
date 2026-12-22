// Помощни функции: JSON отговори, хеширане на пароли, бисквитки, чистене на HTML, ограничения за честота.
export const now = () => Math.floor(Date.now() / 1000);

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}
export const fail = (error, status = 400, extra = {}) => json({ ok: false, error, ...extra }, status);

export async function readJson(request, max = 200_000) {
  const len = Number(request.headers.get("content-length") || 0);
  if (len > max) throw new Error("too_large");
  const text = await request.text();
  if (text.length > max) throw new Error("too_large");
  try { return JSON.parse(text || "{}"); } catch { throw new Error("bad_json"); }
}

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const clip = (s, n) => String(s ?? "").trim().slice(0, n);

export function randomHex(bytes = 16) {
  const a = new Uint8Array(bytes); crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
export async function sha256(s) { return hex(await crypto.subtle.digest("SHA-256", enc.encode(s))); }

// Пароли: PBKDF2-SHA256 (100 000 повторения е максимумът, който Workers позволява)
export async function hashPassword(password, salt = randomHex(16)) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100000 }, key, 256);
  return { salt, hash: hex(bits) };
}
export function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export function getCookie(request, name) {
  const c = request.headers.get("cookie") || "";
  for (const part of c.split(/;\s*/)) { const i = part.indexOf("="); if (i > 0 && part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1)); }
  return "";
}
export function cookieHeader(request, name, value, maxAge) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

// Ограничение на заявките по IP (в D1). Връща true ако е надвишено.
export async function limited(env, request, name, max, seconds) {
  const ip = request.headers.get("cf-connecting-ip") || "local";
  const k = `${name}:${ip}:${Math.floor(now() / seconds)}`;
  const t = now();
  await env.DB.prepare("INSERT INTO ratelimit (k,n,exp) VALUES (?,1,?) ON CONFLICT(k) DO UPDATE SET n=n+1").bind(k, t + seconds * 2).run();
  const row = await env.DB.prepare("SELECT n FROM ratelimit WHERE k=?").bind(k).first();
  if (Math.random() < 0.02) await env.DB.prepare("DELETE FROM ratelimit WHERE exp<?").bind(t).run();
  return (row?.n || 0) > max;
}

// Почистване на HTML от редактора на страници (без скриптове и опасни атрибути)
export function sanitizeHtml(html) {
  let h = String(html || "");
  h = h.replace(/<\s*(script|style|iframe|object|embed)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, "");
  h = h.replace(/<\s*\/?\s*(script|style|iframe|object|embed|link|meta|base)\b[^>]*>/gi, "");
  h = h.replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  h = h.replace(/(href|src|action|formaction)\s*=\s*("|')\s*(javascript|data|vbscript):[^"']*\2/gi, '$1="#"');
  return h;
}

export function slugify(s) {
  const map = { а:"a",б:"b",в:"v",г:"g",д:"d",е:"e",ж:"zh",з:"z",и:"i",й:"y",к:"k",л:"l",м:"m",н:"n",о:"o",п:"p",р:"r",с:"s",т:"t",у:"u",ф:"f",х:"h",ц:"ts",ч:"ch",ш:"sh",щ:"sht",ъ:"a",ь:"",ю:"yu",я:"ya" };
  const t = String(s || "").toLowerCase().split("").map((c) => map[c] ?? c).join("");
  return t.normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "item";
}

export async function notify(env, text) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return;
  try {
    await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text, disable_web_page_preview: true }),
    });
  } catch {}
}

export async function getSetting(env, key, fallback) {
  const r = await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind(key).first();
  if (!r) return fallback;
  try { return JSON.parse(r.value); } catch { return fallback; }
}
export const setSetting = (env, key, value) =>
  env.DB.prepare("INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(key, JSON.stringify(value)).run();
