// Админ API: вход, продукти, снимки, поръчки, чат, запитвания, страници, настройки, екип.
import { json, fail, readJson, clip, now, randomHex, sha256, hashPassword, safeEqual, getCookie, cookieHeader, limited, sanitizeHtml, slugify, getSetting, setSetting } from "./util.js";
import { META } from "./meta.js";
import { adminProduct, sizeList } from "./products.js";

const COOKIE = "pg_admin";
const SESSION_DAYS = 14;
const SLOT_KEYS = ["hero", "split1", "split2", "colhero", ...[0, 1, 2, 3].flatMap((i) => [`hl_women_${i}`, `hl_men_${i}`])];
const IMG_RE = /^\/img\/[A-Za-z0-9/_.-]{3,120}$/;

async function currentUser(env, request) {
  const tok = getCookie(request, COOKIE);
  if (!/^[a-f0-9]{48}$/.test(tok)) return null;
  const row = await env.DB.prepare(
    "SELECT u.id,u.username,u.name,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1")
    .bind(await sha256(tok), now()).first();
  return row || null;
}

async function login(env, request) {
  if (await limited(env, request, "login", 10, 600)) return fail("rate", 429);
  let b; try { b = await readJson(request, 5000); } catch (e) { return fail(e.message); }
  const u = await env.DB.prepare("SELECT * FROM users WHERE username=? AND active=1").bind(clip(b.username, 60).toLowerCase()).first();
  const probe = await hashPassword(String(b.password || ""), u ? u.salt : "0".repeat(32)); // еднакво време за верни и грешни имена
  if (!u || !safeEqual(probe.hash, u.hash)) return fail("login", 401);
  const tok = randomHex(24);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)").bind(await sha256(tok), u.id, now() + SESSION_DAYS * 86400),
    env.DB.prepare("UPDATE users SET last_login=? WHERE id=?").bind(now(), u.id),
    env.DB.prepare("DELETE FROM sessions WHERE expires_at<?").bind(now()),
  ]);
  return json({ ok: true, user: { id: u.id, username: u.username, name: u.name, role: u.role } }, 200, { "Set-Cookie": cookieHeader(request, COOKIE, tok, SESSION_DAYS * 86400) });
}

async function setup(env, request) {
  const n = await env.DB.prepare("SELECT COUNT(*) c FROM users").first();
  if (n.c > 0) return fail("done", 409);
  if (!env.SETUP_KEY) return fail("no_setup_key", 503);
  if (await limited(env, request, "setup", 10, 600)) return fail("rate", 429);
  let b; try { b = await readJson(request, 5000); } catch (e) { return fail(e.message); }
  if (!safeEqual(String(b.key || ""), String(env.SETUP_KEY))) return fail("key", 403);
  const username = clip(b.username, 60).toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(username) || String(b.password || "").length < 8) return fail("invalid");
  const h = await hashPassword(String(b.password));
  await env.DB.prepare("INSERT INTO users (username,name,role,salt,hash,created_at) VALUES (?,?,?,?,?,?)").bind(username, clip(b.name, 80) || username, "owner", h.salt, h.hash, now()).run();
  return json({ ok: true });
}

// ---------- продукти ----------
function cleanProduct(b, ex = {}) {
  const o = {};
  const pick = (k, d) => (b[k] !== undefined ? b[k] : ex[k] !== undefined ? ex[k] : d);
  o.g = pick("g", "w") === "m" ? "m" : "w";
  o.c = META.cats[pick("c", "")] ? pick("c", "") : "bag";
  o.line = META.lines[pick("line", "")] ? pick("line", "") : "archive";
  o.sz = Object.prototype.hasOwnProperty.call(META.sizeSets, pick("sz", "")) ? pick("sz", "") : "";
  o.price = Math.max(0, Math.round(Number(pick("price", 0)) * 100) / 100) || 0;
  o.old = Math.max(0, Math.round(Number(pick("old", 0)) * 100) / 100) || 0;
  if (o.old && o.old <= o.price) o.old = 0;
  o.tags = [...new Set([].concat(pick("tags", [])).filter((t) => ["new", "feat", "gift", "home"].includes(t)))];
  o.name_en = clip(pick("name_en", ""), 160); o.name_bg = clip(pick("name_bg", ""), 160);
  o.color_en = clip(pick("color_en", ""), 80); o.color_bg = clip(pick("color_bg", ""), 80);
  o.desc_en = clip(pick("desc_en", ""), 4000); o.desc_bg = clip(pick("desc_bg", ""), 4000);
  o.tone = /^#[0-9a-fA-F]{6}$/.test(pick("tone", "")) ? pick("tone", "") : "#d9cfc4";
  o.images = [].concat(pick("images", [])).filter((u) => typeof u === "string" && IMG_RE.test(u)).slice(0, 8);
  o.hidden = pick("hidden", 0) ? 1 : 0;
  const stock = pick("stock", null);
  if (stock && typeof stock === "object") {
    const allowed = sizeList({ sz: o.sz }); const s = {};
    for (const k of allowed) s[k] = Math.max(0, Math.min(99999, parseInt(stock[k], 10) || 0));
    o.stock = JSON.stringify(s);
  } else o.stock = null;
  return o;
}
const PCOLS = ["g", "c", "line", "tone", "sz", "price", "old", "tags", "name_en", "name_bg", "color_en", "color_bg", "desc_en", "desc_bg", "images", "stock", "hidden"];
const pvals = (o) => PCOLS.map((k) => (k === "tags" || k === "images" ? JSON.stringify(o[k]) : o[k]));

async function products(env, request, parts) {
  const id = parts[0] ? Number(parts[0]) : null; const m = request.method; const t = now();
  if (!id && m === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM products ORDER BY sort, id").all();
    return json({ ok: true, products: results.map(adminProduct), meta: META });
  }
  if (!id && m === "POST") {
    let b; try { b = await readJson(request); } catch (e) { return fail(e.message); }
    const o = cleanProduct(b);
    if (!o.name_bg && !o.name_en) return fail("name");
    const r = await env.DB.prepare(`INSERT INTO products (slug,${PCOLS.join(",")},sort,created_at,updated_at) VALUES (?,${PCOLS.map(() => "?").join(",")},(SELECT COALESCE(MAX(sort),0)+1 FROM products),?,?)`)
      .bind(slugify(o.name_en || o.name_bg), ...pvals(o), t, t).run();
    const row = await env.DB.prepare("SELECT * FROM products WHERE id=?").bind(r.meta.last_row_id).first();
    return json({ ok: true, product: adminProduct(row) });
  }
  const ex = await env.DB.prepare("SELECT * FROM products WHERE id=?").bind(id).first();
  if (!ex) return fail("notfound", 404);
  if (m === "GET") return json({ ok: true, product: adminProduct(ex) });
  if (m === "PUT") {
    let b; try { b = await readJson(request); } catch (e) { return fail(e.message); }
    const cur = adminProduct(ex);
    const o = cleanProduct(b, { ...cur, hidden: cur.hidden ? 1 : 0 });
    if (!o.name_bg && !o.name_en) return fail("name");
    await env.DB.prepare(`UPDATE products SET ${PCOLS.map((k) => k + "=?").join(",")},updated_at=? WHERE id=?`).bind(...pvals(o), t, id).run();
    return json({ ok: true, product: adminProduct(await env.DB.prepare("SELECT * FROM products WHERE id=?").bind(id).first()) });
  }
  if (m === "DELETE") { await env.DB.prepare("DELETE FROM products WHERE id=?").bind(id).run(); return json({ ok: true }); }
  return fail("method", 405);
}

async function upload(env, request) {
  const type = (request.headers.get("content-type") || "").split(";")[0];
  const ext = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" }[type];
  if (!ext) return fail("type");
  const buf = await request.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > 6_000_000) return fail("size");
  const key = `p/${randomHex(10)}.${ext}`;
  await env.IMAGES.put(key, buf, { httpMetadata: { contentType: type } });
  return json({ ok: true, url: `/img/${key}` });
}

// ---------- поръчки ----------
async function restoreStock(env, items) {
  for (const it of items) {
    const p = await env.DB.prepare("SELECT stock FROM products WHERE id=?").bind(it.id).first();
    if (!p || !p.stock) continue;
    let s; try { s = JSON.parse(p.stock); } catch { continue; }
    s[it.size || ""] = Number(s[it.size || ""] || 0) + it.qty;
    await env.DB.prepare("UPDATE products SET stock=? WHERE id=?").bind(JSON.stringify(s), it.id).run();
  }
}
const orderOut = (o) => ({ ...o, items: JSON.parse(o.items || "[]") });
const STATUSES = ["new", "confirmed", "shipped", "done", "cancelled"];

async function orders(env, request, parts, url) {
  const id = parts[0] ? Number(parts[0]) : null;
  if (!id) {
    const st = url.searchParams.get("status"); const q = clip(url.searchParams.get("q"), 60);
    const where = []; const args = [];
    if (STATUSES.includes(st)) { where.push("status=?"); args.push(st); }
    if (q) { where.push("(number LIKE ? OR name LIKE ? OR phone LIKE ? OR email LIKE ?)"); args.push(...Array(4).fill(`%${q}%`)); }
    const { results } = await env.DB.prepare(`SELECT id,number,status,name,phone,city,payment,total,created_at FROM orders ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY id DESC LIMIT 200`).bind(...args).all();
    const counts = await env.DB.prepare("SELECT status, COUNT(*) c FROM orders GROUP BY status").all();
    return json({ ok: true, orders: results, counts: Object.fromEntries(counts.results.map((r) => [r.status, r.c])) });
  }
  const o = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(id).first();
  if (!o) return fail("notfound", 404);
  if (request.method === "GET") return json({ ok: true, order: orderOut(o) });
  if (request.method === "PUT") {
    let b; try { b = await readJson(request, 10_000); } catch (e) { return fail(e.message); }
    let status = o.status;
    if (b.status && STATUSES.includes(b.status) && b.status !== o.status) {
      if (o.status === "cancelled") return fail("final", 409);
      status = b.status;
      if (status === "cancelled") await restoreStock(env, JSON.parse(o.items || "[]"));
    }
    const note = b.staff_note !== undefined ? clip(b.staff_note, 2000) : o.staff_note;
    await env.DB.prepare("UPDATE orders SET status=?, staff_note=?, updated_at=? WHERE id=?").bind(status, note, now(), id).run();
    return json({ ok: true, order: orderOut(await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(id).first()) });
  }
  return fail("method", 405);
}

// ---------- чат ----------
async function chats(env, request, parts, user) {
  const id = parts[0] || null; const t = now();
  if (!id) {
    const pres = await getSetting(env, "presence", 0);
    if (t - Number(pres) > 20) await setSetting(env, "presence", t);
    const { results } = await env.DB.prepare(
      `SELECT c.*, (SELECT text FROM chat_msgs m WHERE m.chat_id=c.id ORDER BY id DESC LIMIT 1) last_text,
              (SELECT role FROM chat_msgs m WHERE m.chat_id=c.id ORDER BY id DESC LIMIT 1) last_role
       FROM chats c ORDER BY c.last_at DESC LIMIT 100`).all();
    return json({ ok: true, chats: results, unread: results.reduce((a, c) => a + (c.unread > 0 ? 1 : 0), 0) });
  }
  const c = await env.DB.prepare("SELECT * FROM chats WHERE id=?").bind(id).first();
  if (!c) return fail("notfound", 404);
  const sub = parts[1];
  if (!sub && request.method === "GET") {
    const after = Math.max(0, parseInt(new URL(request.url).searchParams.get("after") || "0", 10) || 0);
    const { results } = await env.DB.prepare("SELECT id,role,author,text,created_at FROM chat_msgs WHERE chat_id=? AND id>? ORDER BY id LIMIT 300").bind(id, after).all();
    if (c.unread) await env.DB.prepare("UPDATE chats SET unread=0 WHERE id=?").bind(id).run();
    return json({ ok: true, chat: { ...c, unread: 0 }, msgs: results });
  }
  if (sub === "reply" && request.method === "POST") {
    let b; try { b = await readJson(request, 10_000); } catch (e) { return fail(e.message); }
    const text = clip(b.text, 1500); if (!text) return fail("empty");
    const r = await env.DB.prepare("INSERT INTO chat_msgs (chat_id,role,author,text,created_at) VALUES (?,'staff',?,?,?)").bind(id, user.name, text, t).run();
    await env.DB.prepare("UPDATE chats SET last_staff_at=?, last_at=?, unread=0, status='open' WHERE id=?").bind(t, t, id).run();
    return json({ ok: true, id: r.meta.last_row_id });
  }
  if (sub === "status" && request.method === "POST") {
    let b; try { b = await readJson(request, 2000); } catch (e) { return fail(e.message); }
    const closed = b.status === "closed";
    await env.DB.prepare("UPDATE chats SET status=?, last_staff_at=CASE WHEN ? THEN 0 ELSE last_staff_at END WHERE id=?").bind(closed ? "closed" : "open", closed ? 1 : 0, id).run();
    return json({ ok: true });
  }
  if (!sub && request.method === "DELETE") {
    if (user.role !== "owner") return fail("forbidden", 403);
    await env.DB.batch([env.DB.prepare("DELETE FROM chat_msgs WHERE chat_id=?").bind(id), env.DB.prepare("DELETE FROM chats WHERE id=?").bind(id)]);
    return json({ ok: true });
  }
  return fail("method", 405);
}

// ---------- запитвания ----------
async function inquiries(env, request, parts, url) {
  if (parts[0] === "export.csv") {
    const { results } = await env.DB.prepare("SELECT * FROM inquiries WHERE type='newsletter' ORDER BY id").all();
    const rows = [["email", "език", "дата"], ...results.map((r) => [JSON.parse(r.data).email, r.lang, new Date(r.created_at * 1000).toISOString().slice(0, 10)])];
    const csv = "\ufeff" + rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="newsletter.csv"', "Cache-Control": "no-store" } });
  }
  const id = parts[0] ? Number(parts[0]) : null;
  if (!id && request.method === "GET") {
    const type = url.searchParams.get("type") || "";
    const where = type ? "WHERE type=?" : "WHERE type!='newsletter'";
    const { results } = await env.DB.prepare(`SELECT * FROM inquiries ${where} ORDER BY id DESC LIMIT 300`).bind(...(type ? [type] : [])).all();
    return json({ ok: true, inquiries: results.map((r) => ({ ...r, data: JSON.parse(r.data || "{}") })) });
  }
  if (id && request.method === "PUT") {
    let b; try { b = await readJson(request, 5000); } catch (e) { return fail(e.message); }
    const row = await env.DB.prepare("SELECT * FROM inquiries WHERE id=?").bind(id).first();
    if (!row) return fail("notfound", 404);
    await env.DB.prepare("UPDATE inquiries SET status=?, note=? WHERE id=?").bind(["new", "done"].includes(b.status) ? b.status : row.status, b.note !== undefined ? clip(b.note, 2000) : row.note, id).run();
    return json({ ok: true });
  }
  if (id && request.method === "DELETE") { await env.DB.prepare("DELETE FROM inquiries WHERE id=?").bind(id).run(); return json({ ok: true }); }
  return fail("method", 405);
}

// ---------- страници ----------
async function baselinePage(env, origin, lang, slug) {
  const r = await env.ASSETS.fetch(new Request(`${origin}/${lang}/${slug}.html`));
  if (!r.ok) return null;
  const s = await r.text();
  const inner = s.match(/<div class="page-inner">([\s\S]*?)<\/div><\/main>/);
  if (!inner) return null;
  const title = (s.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "";
  const desc = (s.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "";
  const un = (x) => x.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  return { html: inner[1].trim(), title: un(title), description: un(desc) };
}
const formCount = (h) => (String(h).match(/<form\b/gi) || []).length;

async function pages(env, request, parts, url) {
  if (!parts.length) {
    const { results } = await env.DB.prepare("SELECT lang,slug,updated_at FROM pages").all();
    return json({ ok: true, slugs: META.textPages, edited: results });
  }
  const [lang, slug] = parts;
  if (!["en", "bg"].includes(lang) || !META.textPages.includes(slug)) return fail("notfound", 404);
  const base = await baselinePage(env, url.origin, lang, slug);
  if (!base) return fail("notfound", 404);
  const row = await env.DB.prepare("SELECT * FROM pages WHERE lang=? AND slug=?").bind(lang, slug).first();
  if (request.method === "GET") return json({ ok: true, edited: !!row, hasForm: formCount(base.html) > 0, page: row ? { html: row.html, title: row.title, description: row.description } : base, base });
  if (request.method === "PUT") {
    let b; try { b = await readJson(request, 400_000); } catch (e) { return fail(e.message); }
    const html = sanitizeHtml(b.html);
    if (formCount(html) !== formCount(base.html)) return fail("form_removed");
    if (html.replace(/<[^>]*>/g, "").trim().length < 3) return fail("empty");
    await env.DB.prepare("INSERT INTO pages (lang,slug,title,description,html,updated_at,updated_by) VALUES (?,?,?,?,?,?,?) ON CONFLICT(lang,slug) DO UPDATE SET title=excluded.title,description=excluded.description,html=excluded.html,updated_at=excluded.updated_at,updated_by=excluded.updated_by")
      .bind(lang, slug, clip(b.title, 160), clip(b.description, 320), html, now(), request._user.name).run();
    return json({ ok: true });
  }
  if (request.method === "DELETE") { await env.DB.prepare("DELETE FROM pages WHERE lang=? AND slug=?").bind(lang, slug).run(); return json({ ok: true }); }
  return fail("method", 405);
}

// ---------- настройки ----------
async function settings(env, request) {
  const keys = ["shipping", "announce", "bot", "pay", "bank", "slots", "quick"];
  if (request.method === "GET") {
    const out = {}; for (const k of keys) out[k] = await getSetting(env, k, null);
    return json({ ok: true, settings: out, slotKeys: SLOT_KEYS });
  }
  let b; try { b = await readJson(request, 30_000); } catch (e) { return fail(e.message); }
  if (b.shipping) await setSetting(env, "shipping", { price: Math.max(0, Number(b.shipping.price) || 0), freeOver: Math.max(0, Number(b.shipping.freeOver) || 0) });
  if (b.announce) await setSetting(env, "announce", { enabled: !!b.announce.enabled, en: clip(b.announce.en, 200), bg: clip(b.announce.bg, 200) });
  if (b.bot) await setSetting(env, "bot", { enabled: !!b.bot.enabled });
  if (b.pay) { const p = [].concat(b.pay).filter((x) => ["cod", "bank"].includes(x)); await setSetting(env, "pay", p.length ? p : ["cod"]); }
  if (b.bank) await setSetting(env, "bank", { en: clip(b.bank.en, 600), bg: clip(b.bank.bg, 600) });
  if (b.slots) { const s = {}; for (const k of SLOT_KEYS) if (typeof b.slots[k] === "string" && IMG_RE.test(b.slots[k])) s[k] = b.slots[k]; await setSetting(env, "slots", s); }
  if (b.quick) await setSetting(env, "quick", [].concat(b.quick).map((x) => clip(x, 300)).filter(Boolean).slice(0, 10));
  return json({ ok: true });
}

// ---------- екип ----------
async function users(env, request, parts, user) {
  if (user.role !== "owner") return fail("forbidden", 403);
  const id = parts[0] ? Number(parts[0]) : null;
  if (!id && request.method === "GET") {
    const { results } = await env.DB.prepare("SELECT id,username,name,role,active,created_at,last_login FROM users ORDER BY id").all();
    return json({ ok: true, users: results });
  }
  let b = {}; if (request.method !== "DELETE") { try { b = await readJson(request, 5000); } catch (e) { return fail(e.message); } }
  if (!id && request.method === "POST") {
    const username = clip(b.username, 60).toLowerCase();
    if (!/^[a-z0-9._-]{3,40}$/.test(username) || String(b.password || "").length < 8) return fail("invalid");
    if (await env.DB.prepare("SELECT id FROM users WHERE username=?").bind(username).first()) return fail("exists", 409);
    const h = await hashPassword(String(b.password));
    await env.DB.prepare("INSERT INTO users (username,name,role,salt,hash,created_at) VALUES (?,?,?,?,?,?)").bind(username, clip(b.name, 80) || username, b.role === "owner" ? "owner" : "staff", h.salt, h.hash, now()).run();
    return json({ ok: true });
  }
  const target = await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(id).first();
  if (!target) return fail("notfound", 404);
  const owners = (await env.DB.prepare("SELECT COUNT(*) c FROM users WHERE role='owner' AND active=1").first()).c;
  if (request.method === "PUT") {
    const role = b.role === "owner" ? "owner" : b.role === "staff" ? "staff" : target.role;
    const active = b.active === undefined ? target.active : b.active ? 1 : 0;
    if (target.role === "owner" && target.active && owners <= 1 && (role !== "owner" || !active)) return fail("last_owner", 409);
    let salt = target.salt, hash = target.hash;
    if (b.password) { if (String(b.password).length < 8) return fail("invalid"); ({ salt, hash } = await hashPassword(String(b.password))); }
    await env.DB.prepare("UPDATE users SET name=?, role=?, active=?, salt=?, hash=? WHERE id=?").bind(clip(b.name, 80) || target.name, role, active, salt, hash, id).run();
    if (!active || b.password) await env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(id).run();
    return json({ ok: true });
  }
  if (request.method === "DELETE") {
    if (id === user.id) return fail("self", 409);
    if (target.role === "owner" && owners <= 1) return fail("last_owner", 409);
    await env.DB.batch([env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(id), env.DB.prepare("DELETE FROM users WHERE id=?").bind(id)]);
    return json({ ok: true });
  }
  return fail("method", 405);
}

async function summary(env) {
  const t = now(); const day = t - 86400, week = t - 7 * 86400;
  const one = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).first()) || {};
  const [no, uc, ni, td, wk, ps] = await Promise.all([
    one("SELECT COUNT(*) c FROM orders WHERE status='new'"), one("SELECT COUNT(*) c FROM chats WHERE unread>0"),
    one("SELECT COUNT(*) c FROM inquiries WHERE status='new' AND type!='newsletter'"),
    one("SELECT COUNT(*) c, COALESCE(SUM(total),0) s FROM orders WHERE created_at>? AND status!='cancelled'", day),
    one("SELECT COUNT(*) c, COALESCE(SUM(total),0) s FROM orders WHERE created_at>? AND status!='cancelled'", week),
    env.DB.prepare("SELECT * FROM products WHERE stock IS NOT NULL AND hidden=0").all(),
  ]);
  const low = [];
  for (const p of ps.results) {
    const s = JSON.parse(p.stock || "{}"); const left = Object.entries(s).filter(([, n]) => n <= 2);
    if (left.length) low.push({ id: p.id, name: p.name_bg || p.name_en, left: left.map(([k, n]) => `${k || "—"}: ${n}`).join(", ") });
  }
  const recent = await env.DB.prepare("SELECT id,number,status,name,total,created_at FROM orders ORDER BY id DESC LIMIT 6").all();
  return json({ ok: true, newOrders: no.c, unreadChats: uc.c, newInquiries: ni.c, today: { n: td.c, sum: td.s }, week: { n: wk.c, sum: wk.s }, low: low.slice(0, 12), recent: recent.results });
}

export async function handleAdmin(request, env, url) {
  const parts = url.pathname.replace(/^\/api\/admin\/?/, "").split("/").filter(Boolean);
  const head = parts.shift() || "";
  if (head === "login" && request.method === "POST") return login(env, request);
  if (head === "setup" && request.method === "POST") return setup(env, request);
  if (head === "setup" && request.method === "GET") {
    const n = await env.DB.prepare("SELECT COUNT(*) c FROM users").first();
    return json({ ok: true, needed: n.c === 0, configured: !!env.SETUP_KEY });
  }
  const user = await currentUser(env, request);
  if (!user) return fail("auth", 401);
  if (request.method !== "GET" && request.headers.get("x-requested-with") !== "pelagia") return fail("csrf", 403);
  request._user = user;
  switch (head) {
    case "me": return json({ ok: true, user, quick: await getSetting(env, "quick", []) });
    case "logout": {
      const tok = getCookie(request, COOKIE);
      if (tok) await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await sha256(tok)).run();
      return json({ ok: true }, 200, { "Set-Cookie": cookieHeader(request, COOKIE, "", 0) });
    }
    case "password": {
      let b; try { b = await readJson(request, 3000); } catch (e) { return fail(e.message); }
      const u = await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(user.id).first();
      const old = await hashPassword(String(b.old || ""), u.salt);
      if (!safeEqual(old.hash, u.hash)) return fail("old", 403);
      if (String(b.new || "").length < 8) return fail("invalid");
      const h = await hashPassword(String(b.new));
      await env.DB.prepare("UPDATE users SET salt=?, hash=? WHERE id=?").bind(h.salt, h.hash, user.id).run();
      return json({ ok: true });
    }
    case "summary": return summary(env);
    case "meta": return json({ ok: true, meta: META });
    case "products": return products(env, request, parts);
    case "upload": return request.method === "POST" ? upload(env, request) : fail("method", 405);
    case "orders": return orders(env, request, parts, url);
    case "chats": return chats(env, request, parts, user);
    case "inquiries": return inquiries(env, request, parts, url);
    case "pages": return pages(env, request, parts, url);
    case "settings": return user.role === "owner" ? settings(env, request) : fail("forbidden", 403);
    case "users": return users(env, request, parts, user);
    default: return fail("notfound", 404);
  }
}
