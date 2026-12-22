// Публични заявки от сайта: каталог, поръчки, формуляри, чат.
import { json, fail, readJson, clip, now, randomHex, limited, notify, getSetting } from "./util.js";
import { publicProduct, availability, sizeList } from "./products.js";

export async function catalog(env, url) {
  const lang = url.searchParams.get("lang") === "bg" ? "bg" : "en";
  const { results } = await env.DB.prepare("SELECT * FROM products WHERE hidden=0 ORDER BY sort, id").all();
  const products = results.map((p) => publicProduct(p, lang));
  const collection = results.filter((p) => (p.tags || "").includes('"home"')).slice(0, 4).map((p) => p.id);
  const [shipping, announce, bot, pay, slots] = await Promise.all([
    getSetting(env, "shipping", { price: 8, freeOver: 300 }), getSetting(env, "announce", {}),
    getSetting(env, "bot", { enabled: true }), getSetting(env, "pay", ["cod"]), getSetting(env, "slots", {}),
  ]);
  return json({
    products, collection, slots,
    settings: { shipping, announce: announce.enabled ? announce[lang] || "" : "", bot: bot.enabled !== false, pay },
  }, 200, { "Cache-Control": "public, max-age=15" });
}

const ORDER_FIELDS = ["name", "phone", "email", "city", "address"];
export async function createOrder(env, request) {
  if (await limited(env, request, "order", 8, 600)) return fail("rate", 429);
  let b; try { b = await readJson(request); } catch (e) { return fail(e.message); }
  if (b.website) return json({ ok: true, number: "PG-0000", total: 0 }); // капан за ботове
  const c = b.customer || {};
  const cust = { name: clip(c.name, 120), phone: clip(c.phone, 40), email: clip(c.email, 160), city: clip(c.city, 80), address: clip(c.address, 300), note: clip(c.note, 600) };
  if (ORDER_FIELDS.some((f) => !cust[f]) || !/^\S+@\S+\.\S+$/.test(cust.email)) return fail("invalid");
  const items = Array.isArray(b.items) ? b.items.slice(0, 30) : [];
  if (!items.length) return fail("empty");
  const ids = [...new Set(items.map((i) => Number(i.id)).filter(Number.isFinite))];
  if (!ids.length) return fail("empty");
  const { results } = await env.DB.prepare(`SELECT * FROM products WHERE hidden=0 AND id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all();
  const byId = new Map(results.map((p) => [p.id, p]));
  const lines = []; const stockNext = new Map(); let subtotal = 0;
  for (const it of items) {
    const p = byId.get(Number(it.id)); if (!p) return fail("invalid");
    const qty = Math.max(1, Math.min(10, parseInt(it.qty, 10) || 1));
    const size = clip(it.size, 12);
    if (p.sz && !sizeList(p).includes(size)) return fail("invalid");
    const a = availability(p);
    if (a.stock) {
      const cur = stockNext.get(p.id) || { ...a.stock };
      if (Number(cur[size] || 0) < qty) return fail("stock", 409);
      cur[size] = Number(cur[size]) - qty; stockNext.set(p.id, cur);
    }
    const name = b.lang === "bg" ? p.name_bg || p.name_en : p.name_en || p.name_bg;
    lines.push({ id: p.id, name, size, qty, price: p.price });
    subtotal += p.price * qty;
  }
  const shipCfg = await getSetting(env, "shipping", { price: 8, freeOver: 300 });
  const shipping = !shipCfg.price || subtotal >= shipCfg.freeOver ? 0 : Number(shipCfg.price);
  const pay = await getSetting(env, "pay", ["cod"]);
  const payment = pay.includes(b.payment) ? b.payment : pay[0] || "cod";
  const t = now(); const lang = b.lang === "en" ? "en" : "bg";
  const ins = await env.DB.prepare(
    "INSERT INTO orders (number,status,lang,name,phone,email,city,address,note,payment,subtotal,shipping,total,items,created_at,updated_at) VALUES ('', 'new',?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .bind(lang, cust.name, cust.phone, cust.email, cust.city, cust.address, cust.note, payment, subtotal, shipping, subtotal + shipping, JSON.stringify(lines), t, t).run();
  const id = ins.meta.last_row_id; const number = "PG-" + (1000 + id);
  const stmts = [env.DB.prepare("UPDATE orders SET number=? WHERE id=?").bind(number, id)];
  for (const [pid, st] of stockNext) stmts.push(env.DB.prepare("UPDATE products SET stock=?, updated_at=? WHERE id=?").bind(JSON.stringify(st), t, pid));
  await env.DB.batch(stmts);
  await notify(env, `🛍 Нова поръчка ${number}\n${cust.name}, ${cust.phone}\nОбщо: ${(subtotal + shipping).toFixed(2)} €\n${new URL(request.url).origin}/admin/#/orders/${id}`);
  const bank = payment === "bank" ? (await getSetting(env, "bank", {}))[lang] || "" : "";
  return json({ ok: true, number, total: subtotal + shipping, payment, bank });
}

export async function submitForm(env, request) {
  if (await limited(env, request, "form", 10, 600)) return fail("rate", 429);
  let b; try { b = await readJson(request); } catch (e) { return fail(e.message); }
  if (b.website) return json({ ok: true });
  const allowed = ["contact", "book-appointment", "online-stylist", "newsletter"];
  const type = allowed.includes(b.type) ? b.type : "other";
  const fields = {};
  for (const [k, v] of Object.entries(b.fields || {}).slice(0, 20)) fields[clip(k, 40)] = clip(v, 2000);
  if (type === "newsletter") {
    if (!/^\S+@\S+\.\S+$/.test(fields.email || "")) return fail("invalid");
    const dup = await env.DB.prepare("SELECT id FROM inquiries WHERE type='newsletter' AND data LIKE ?").bind(`%"email":"${fields.email.replace(/["%_\\]/g, "")}"%`).first();
    if (dup) return json({ ok: true });
  }
  await env.DB.prepare("INSERT INTO inquiries (type,data,lang,status,created_at) VALUES (?,?,?,?,?)")
    .bind(type, JSON.stringify(fields), b.lang === "en" ? "en" : "bg", type === "newsletter" ? "done" : "new", now()).run();
  if (type !== "newsletter") await notify(env, `✉️ Ново запитване (${type})\n${fields.name || ""} ${fields.email || ""}\n${new URL(request.url).origin}/admin/#/inquiries`);
  return json({ ok: true });
}

// ---------- чат ----------
async function staffOnline(env) { const t = await getSetting(env, "presence", 0); return now() - Number(t) < 90; }

export async function chatMessage(env, request) {
  if (await limited(env, request, "chat", 30, 300)) return fail("rate", 429);
  let b; try { b = await readJson(request, 20_000); } catch (e) { return fail(e.message); }
  const text = clip(b.text, 1500); if (!text) return fail("empty");
  const t = now(); let chat = null;
  if (/^[a-f0-9]{32}$/.test(b.chatId || "")) chat = await env.DB.prepare("SELECT * FROM chats WHERE id=?").bind(b.chatId).first();
  const lang = b.lang === "en" ? "en" : "bg";
  if (!chat) {
    const id = randomHex(16);
    await env.DB.prepare("INSERT INTO chats (id,lang,page,status,unread,created_at,last_at) VALUES (?,?,?,'open',0,?,?)").bind(id, lang, clip(b.page, 200), t, t).run();
    chat = { id, last_notify_at: 0, last_staff_at: 0 };
  }
  const r = await env.DB.prepare("INSERT INTO chat_msgs (chat_id,role,text,created_at) VALUES (?,'visitor',?,?)").bind(chat.id, text, t).run();
  await env.DB.prepare("UPDATE chats SET unread=unread+1, last_at=?, status='open', page=? WHERE id=?").bind(t, clip(b.page, 200), chat.id).run();
  if (t - (chat.last_notify_at || 0) > 300) {
    await env.DB.prepare("UPDATE chats SET last_notify_at=? WHERE id=?").bind(t, chat.id).run();
    await notify(env, `💬 Нов чат (${lang.toUpperCase()}): ${text.slice(0, 200)}\n${new URL(request.url).origin}/admin/#/chat/${chat.id}`);
  }
  return json({ ok: true, chatId: chat.id, id: r.meta.last_row_id, online: await staffOnline(env), staffActive: t - (chat.last_staff_at || 0) < 900 });
}

export async function chatBot(env, request) {
  let b; try { b = await readJson(request, 10_000); } catch (e) { return fail(e.message); }
  const chat = /^[a-f0-9]{32}$/.test(b.chatId || "") ? await env.DB.prepare("SELECT id FROM chats WHERE id=?").bind(b.chatId).first() : null;
  if (!chat) return fail("nochat", 404);
  const r = await env.DB.prepare("INSERT INTO chat_msgs (chat_id,role,text,created_at) VALUES (?,'bot',?,?)").bind(chat.id, clip(b.text, 1500), now()).run();
  return json({ ok: true, id: r.meta.last_row_id });
}

export async function chatPoll(env, url) {
  const id = url.searchParams.get("chatId") || "";
  if (!/^[a-f0-9]{32}$/.test(id)) return fail("nochat", 404);
  const chat = await env.DB.prepare("SELECT * FROM chats WHERE id=?").bind(id).first();
  if (!chat) return fail("nochat", 404);
  const after = Math.max(0, parseInt(url.searchParams.get("after") || "0", 10) || 0);
  const { results } = await env.DB.prepare("SELECT id,role,text,created_at FROM chat_msgs WHERE chat_id=? AND id>? ORDER BY id LIMIT 100").bind(id, after).all();
  return json({ ok: true, msgs: results, online: await staffOnline(env), staffActive: now() - (chat.last_staff_at || 0) < 900 });
}
