/* PELAGIA админ панел (на български, без външни библиотеки) */
(function () {
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const app = $("#app");
let ME = null, META = null, QUICK = [], timers = [], CHATS = null, seenTs = null, soundOn = true;

const ERR = {
  login: "Грешно потребителско име или парола.", rate: "Твърде много опити. Опитайте отново след няколко минути.",
  invalid: "Проверете въведените данни (паролата трябва да е поне 8 символа).", name: "Въведете име на продукта.",
  form_removed: "Формулярът в тази страница не може да бъде премахнат.", last_owner: "Трябва да остане поне един собственик.",
  self: "Не можете да изтриете собствения си профил.", exists: "Вече има потребител с това име.", key: "Грешен ключ за настройка.",
  no_setup_key: "На сървъра не е зададена тайната SETUP_KEY.", final: "Отказана поръчка не може да се променя.",
  forbidden: "Нямате права за това действие.", size: "Снимката е твърде голяма.", type: "Позволени са само JPG, PNG и WebP снимки.",
  old: "Старата парола не е вярна.", empty: "Полето е празно.", notfound: "Не е намерено.", done: "Вече е настроено.",
};
const errMsg = (d) => ERR[d && d.error] || "Възникна грешка. Опитайте отново.";
const eur = (n) => (Math.round(Number(n || 0) * 100) / 100).toLocaleString("bg-BG", { maximumFractionDigits: 2 }) + " €";
const dt = (ts) => (ts ? new Date(ts * 1000).toLocaleString("bg-BG", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
const tm = (ts) => new Date(ts * 1000).toLocaleTimeString("bg-BG", { hour: "2-digit", minute: "2-digit" });
function ago(ts) {
  const s = Math.max(0, Math.floor(Date.now() / 1000 - ts));
  if (s < 60) return "току-що"; if (s < 3600) return Math.floor(s / 60) + " мин"; if (s < 86400) return Math.floor(s / 3600) + " ч";
  return Math.floor(s / 86400) + " дни";
}
function toast(msg, bad) {
  const t = $("#toast"); t.textContent = msg; t.className = "show" + (bad ? " bad" : "");
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.className = ""), 3200);
}
async function api(method, path, body, opts = {}) {
  const init = { method, credentials: "same-origin", headers: { "X-Requested-With": "pelagia" } };
  if (body !== undefined) {
    if (opts.raw) { init.body = body; init.headers["Content-Type"] = opts.type; }
    else { init.body = JSON.stringify(body); init.headers["Content-Type"] = "application/json"; }
  }
  const r = await fetch("/api/admin" + path, init);
  let d = null; try { d = await r.json(); } catch (e) {}
  if (r.status === 401 && !opts.noAuth) { ME = null; stopAll(); showLogin(); throw new Error("auth"); }
  return { status: r.status, ok: r.ok && !!d && d.ok !== false, data: d || {} };
}
function every(ms, fn) { const id = setInterval(fn, ms); timers.push(id); return id; }
function clearTimers() { timers.forEach(clearInterval); timers = []; }
let globalTimer = null;
function stopAll() { clearTimers(); clearInterval(globalTimer); globalTimer = null; }

const STATUS = { new: "Нова", confirmed: "Потвърдена", shipped: "Изпратена", done: "Завършена", cancelled: "Отказана" };
const PAY = { cod: "Наложен платеж", bank: "Банков превод" };
const TYPES = { contact: "Контакт", "book-appointment": "Запазване на час", "online-stylist": "Онлайн стилист", newsletter: "Бюлетин", other: "Друго" };
const PAGE_NAMES = { "book-appointment": "Запази час в бутик", "boutique-services": "Услуги в бутика", boutiques: "Бутици", contact: "Контакт", "cookie-policy": "Политика за бисквитки",
  "customer-care": "Грижа за клиента", delivery: "Доставка", faq: "Често задавани въпроси", journal: "Дневник", "online-stylist": "Онлайн стилист", payment: "Плащане",
  privacy: "Поверителност", returns: "Връщане и замяна", "size-guide": "Таблица с размери", terms: "Общи условия" };
const SLOT_NAMES = { hero: "Голямата снимка най-горе на началната страница", split1: "Начало: първа секция със снимка", split2: "Начало: втора секция със снимка", colhero: "Начало: голямата снимка в „Колекция“" };
["Обувки", "Чанти", "Бижута", "Облекло"].forEach((n, i) => (SLOT_NAMES["hl_women_" + i] = `Жени: плочка „${n}“`));
["Обувки", "Чанти", "Аксесоари", "Облекло"].forEach((n, i) => (SLOT_NAMES["hl_men_" + i] = `Мъже: плочка „${n}“`));

/* ------------ звук и известия ------------ */
let actx = null;
function beep() {
  if (!soundOn) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.18].forEach((d, i) => { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = i ? 1040 : 780; o.connect(g); g.connect(actx.destination);
      g.gain.setValueAtTime(0.0001, actx.currentTime + d); g.gain.exponentialRampToValueAtTime(0.25, actx.currentTime + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + d + 0.16); o.start(actx.currentTime + d); o.stop(actx.currentTime + d + 0.2); });
  } catch (e) {}
}
function desktopNotify(title, body) {
  try { if ("Notification" in window && Notification.permission === "granted") new Notification(title, { body }); } catch (e) {}
}

/* ------------ вход ------------ */
async function showLogin() {
  stopAll();
  const s = await api("GET", "/setup", undefined, { noAuth: true }).catch(() => ({ data: {} }));
  const first = s.data.needed;
  app.innerHTML = `<div class="login-wrap"><form class="login" id="lf" autocomplete="on">
    <img src="/assets/img/crown.png" alt=""><h1>PELAGIA</h1>
    <p class="sub">${first ? "Първоначална настройка: създайте първия собственик" : "Админ панел"}</p>
    ${first ? (s.data.configured ? "" : '<div class="note">На сървъра още не е зададена тайната <b>SETUP_KEY</b>. Вижте инструкциите (README).</div>') + '<label class="f"><span>Ключ за настройка (SETUP_KEY)</span><input type="password" name="key" required></label><label class="f"><span>Вашето име</span><input type="text" name="name" required></label>' : ""}
    <label class="f"><span>Потребителско име</span><input type="text" name="username" autocomplete="username" autocapitalize="none" required></label>
    <label class="f"><span>Парола ${first ? "(поне 8 символа)" : ""}</span><input type="password" name="password" autocomplete="${first ? "new-password" : "current-password"}" required></label>
    <p class="err" id="le"></p><button class="btn pri" style="width:100%" type="submit">${first ? "Създай и влез" : "Вход"}</button></form></div>`;
  $("#lf").onsubmit = async (e) => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); $("#le").textContent = "";
    if (first) { const r = await api("POST", "/setup", f, { noAuth: true }); if (!r.ok) { $("#le").textContent = errMsg(r.data); return; } }
    const r = await api("POST", "/login", { username: f.username, password: f.password }, { noAuth: true });
    if (!r.ok) { $("#le").textContent = errMsg(r.data); return; }
    ME = r.data.user; boot();
  };
}

/* ------------ оформление ------------ */
const NAV = [["dashboard", "Табло"], ["orders", "Поръчки", "o"], ["chat", "Чат със клиенти", "c"], ["products", "Продукти"], ["inquiries", "Запитвания", "i"], ["pages", "Текстове на страниците"], ["settings", "Настройки", "owner"], ["team", "Екип", "owner"], ["account", "Моят профил"]];
function shell() {
  app.innerHTML = `<div class="topbar"><button id="burger" aria-label="Меню">☰</button><b>PELAGIA</b><span></span></div>
  <div class="shell"><aside class="side" id="side"><div class="brand"><img src="/assets/img/crown.png" alt="">PELAGIA</div>
  ${NAV.filter((n) => n[2] !== "owner" || ME.role === "owner").map((n) => `<a class="nav" href="#/${n[0]}" data-r="${n[0]}"><span>${n[1]}</span>${n[2] === "o" || n[2] === "c" || n[2] === "i" ? `<span class="badge zero" id="bd-${n[2]}">0</span>` : ""}</a>`).join("")}
  <span class="sp"></span><a class="nav" href="/bg/index.html" target="_blank" rel="noopener"><span>Отвори сайта ↗</span></a>
  <a class="nav" href="#" id="notif"><span>🔔 Известия на екрана</span></a><a class="nav" href="#" id="snd"><span>🔊 Звук: включен</span></a>
  <div class="who">${esc(ME.name)} · ${ME.role === "owner" ? "собственик" : "служител"}<br><a href="#" id="out" style="color:#cfb53b">Изход</a></div></aside>
  <main class="main" id="view"></main></div>`;
  $("#burger").onclick = () => $("#side").classList.toggle("open");
  $("#side").addEventListener("click", (e) => { if (e.target.closest("a[data-r]")) $("#side").classList.remove("open"); });
  $("#out").onclick = async (e) => { e.preventDefault(); await api("POST", "/logout", {}).catch(() => {}); ME = null; stopAll(); showLogin(); };
  $("#notif").onclick = async (e) => { e.preventDefault(); if (!("Notification" in window)) return toast("Браузърът не поддържа известия", true); const p = await Notification.requestPermission(); toast(p === "granted" ? "Известията са включени" : "Известията не са разрешени", p !== "granted"); };
  $("#snd").onclick = (e) => { e.preventDefault(); soundOn = !soundOn; $("#snd span").textContent = "🔊 Звук: " + (soundOn ? "включен" : "изключен"); if (soundOn) beep(); };
}
function setBadge(k, n) { const b = $("#bd-" + k); if (!b) return; b.textContent = n; b.classList.toggle("zero", !n); }

async function globalPoll(full) {
  try {
    const c = await api("GET", "/chats");
    if (c.ok) {
      CHATS = c.data; setBadge("c", c.data.unread);
      const newest = c.data.chats.filter((x) => x.unread > 0 && x.last_role === "visitor").reduce((a, x) => Math.max(a, x.last_at), 0);
      if (seenTs === null) seenTs = newest;
      else if (newest > seenTs) {
        seenTs = newest; beep(); const x = c.data.chats.find((y) => y.last_at === newest);
        desktopNotify("Ново съобщение в чата", x ? x.last_text : "");
      }
      if (window.__onChats) window.__onChats(c.data);
    }
    if (full) {
      const s = await api("GET", "/summary");
      if (s.ok) { if (typeof window.__lastNew === "number" && s.data.newOrders > window.__lastNew) { beep(); desktopNotify("Нова поръчка", "Постъпи нова поръчка"); } window.__lastNew = s.data.newOrders; setBadge("o", s.data.newOrders); setBadge("i", s.data.newInquiries); }
    }
  } catch (e) {}
}
function startGlobal() { clearInterval(globalTimer); let n = 0; globalPoll(true); globalTimer = setInterval(() => globalPoll(++n % 6 === 0), 5000); }

/* ------------ рутер ------------ */
const VIEWS = {};
async function route() {
  if (!ME) return;
  clearTimers(); window.__onChats = null;
  const h = location.hash.replace(/^#\/?/, "") || "dashboard";
  const [seg, ...args] = h.split("/");
  const name = VIEWS[seg] ? seg : "dashboard";
  $$("a[data-r]").forEach((a) => a.classList.toggle("on", a.dataset.r === name));
  const v = $("#view"); v.innerHTML = '<p class="boot">Зареждане…</p>';
  try { await VIEWS[name](v, args); } catch (e) { if (e.message !== "auth") { console.error(e); v.innerHTML = '<div class="card"><p class="err">Възникна грешка при зареждане. Опитайте да презаредите страницата.</p></div>'; } }
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);

/* ------------ табло ------------ */
VIEWS.dashboard = async (v) => {
  const r = await api("GET", "/summary"); const d = r.data;
  v.innerHTML = `<h1>Здравейте, ${esc(ME.name)}!</h1><p class="sub">Ето какво се случва в магазина.</p>
  <div class="stats">
    <a class="stat ${d.newOrders ? "hot" : ""}" href="#/orders"><b>${d.newOrders}</b><span>нови поръчки за обработка</span></a>
    <a class="stat ${d.unreadChats ? "hot" : ""}" href="#/chat"><b>${d.unreadChats}</b><span>чата чакат отговор</span></a>
    <a class="stat ${d.newInquiries ? "hot" : ""}" href="#/inquiries"><b>${d.newInquiries}</b><span>нови запитвания</span></a>
    <div class="stat"><b>${eur(d.today.sum)}</b><span>продажби за 24 часа (${d.today.n} поръчки)</span></div>
    <div class="stat"><b>${eur(d.week.sum)}</b><span>продажби за 7 дни (${d.week.n} поръчки)</span></div></div>
  <div class="row noprint" style="margin-bottom:20px"><a class="btn pri" href="#/products/new">+ Нов продукт</a><a class="btn" href="#/orders">Всички поръчки</a><a class="btn" href="#/chat">Отвори чата</a></div>
  <div class="grid2"><div class="card"><h2>Последни поръчки</h2>${d.recent.length ? `<div class="tblwrap"><table class="tbl"><tbody>${d.recent.map((o) => `<tr class="click" onclick="location.hash='#/orders/${o.id}'"><td><b>${esc(o.number)}</b><br><small>${dt(o.created_at)}</small></td><td>${esc(o.name)}</td><td>${eur(o.total)}</td><td><span class="pill ${o.status}">${STATUS[o.status]}</span></td></tr>`).join("")}</tbody></table></div>` : '<p class="mute">Все още няма поръчки.</p>'}</div>
  <div class="card"><h2>Ниска наличност</h2>${d.low.length ? d.low.map((p) => `<p><a href="#/products/${p.id}"><b>${esc(p.name)}</b></a><br><small>Остават: ${esc(p.left)}</small></p>`).join("") : '<p class="mute">Няма продукти с ниска наличност. (Наличността се следи само за продукти, при които сте я включили.)</p>'}</div></div>`;
};

/* ------------ поръчки ------------ */
let ordFilter = "", ordQ = "";
VIEWS.orders = async (v, args) => {
  if (args[0]) return orderDetail(v, args[0]);
  const load = async () => {
    const r = await api("GET", `/orders?status=${ordFilter}&q=${encodeURIComponent(ordQ)}`); const c = r.data.counts || {};
    const total = Object.values(c).reduce((a, b) => a + b, 0);
    $("#ochips").innerHTML = [["", "Всички", total], ...Object.entries(STATUS).map(([k, l]) => [k, l, c[k] || 0])].map(([k, l, n]) => `<a class="chip ${ordFilter === k ? "on" : ""}" href="#" data-s="${k}">${l} (${n})</a>`).join("");
    $("#otbl").innerHTML = r.data.orders.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>Номер</th><th>Клиент</th><th>Град</th><th>Плащане</th><th>Сума</th><th>Статус</th></tr></thead><tbody>${r.data.orders.map((o) => `<tr class="click" onclick="location.hash='#/orders/${o.id}'"><td><b>${esc(o.number)}</b><br><small>${dt(o.created_at)}</small></td><td>${esc(o.name)}<br><small>${esc(o.phone)}</small></td><td>${esc(o.city)}</td><td>${PAY[o.payment] || o.payment}</td><td><b>${eur(o.total)}</b></td><td><span class="pill ${o.status}">${STATUS[o.status]}</span></td></tr>`).join("")}</tbody></table></div>` : '<div class="empty">Няма поръчки по тези критерии.</div>';
  };
  v.innerHTML = `<h1>Поръчки</h1><p class="sub">Кликнете върху поръчка, за да я прегледате и да смените статуса ѝ.</p><div class="chips" id="ochips"></div><div class="row" style="margin-bottom:14px"><input type="search" id="oq" placeholder="Търсене по номер, име, телефон, имейл…" value="${esc(ordQ)}" style="max-width:420px"></div><div id="otbl"></div>`;
  $("#ochips").onclick = (e) => { const a = e.target.closest("a[data-s]"); if (!a) return; e.preventDefault(); ordFilter = a.dataset.s; load(); };
  let t; $("#oq").oninput = (e) => { clearTimeout(t); t = setTimeout(() => { ordQ = e.target.value.trim(); load(); }, 300); };
  await load(); every(20000, load);
};
async function orderDetail(v, id) {
  const r = await api("GET", "/orders/" + id); if (!r.ok) { v.innerHTML = '<div class="card">Поръчката не е намерена.</div>'; return; }
  const draw = (o) => {
    const next = { new: [["confirmed", "Потвърди поръчката", "ok"]], confirmed: [["shipped", "Маркирай като изпратена", "pri"]], shipped: [["done", "Маркирай като завършена", "ok"]] }[o.status] || [];
    v.innerHTML = `<p class="noprint"><a href="#/orders">← Всички поръчки</a></p>
    <div class="row sp-b"><div><h1>Поръчка ${esc(o.number)}</h1><p class="sub">${dt(o.created_at)} · <span class="pill ${o.status}">${STATUS[o.status]}</span></p></div>
    <div class="row noprint">${next.map(([s, l, c]) => `<button class="btn ${c}" data-st="${s}">${l}</button>`).join("")}${["new", "confirmed", "shipped"].includes(o.status) ? '<button class="btn bad" data-st="cancelled">Откажи поръчката</button>' : ""}<button class="btn" id="prt">🖨 Принтирай</button></div></div>
    <div class="grid2"><div class="card"><h2>Клиент</h2><dl class="kv"><dt>Име</dt><dd>${esc(o.name)}</dd><dt>Телефон</dt><dd><a href="tel:${esc(o.phone)}">${esc(o.phone)}</a></dd><dt>Имейл</dt><dd><a href="mailto:${esc(o.email)}">${esc(o.email)}</a></dd><dt>Град</dt><dd>${esc(o.city)}</dd><dt>Адрес</dt><dd>${esc(o.address)}</dd><dt>Бележка</dt><dd>${esc(o.note) || "—"}</dd><dt>Език</dt><dd>${o.lang === "bg" ? "Български" : "Английски"}</dd></dl></div>
    <div class="card"><h2>Плащане и доставка</h2><dl class="kv"><dt>Плащане</dt><dd>${PAY[o.payment] || o.payment}</dd><dt>Артикули</dt><dd>${eur(o.subtotal)}</dd><dt>Доставка</dt><dd>${o.shipping ? eur(o.shipping) : "Безплатна"}</dd><dt><b>Общо</b></dt><dd><b>${eur(o.total)}</b></dd></dl></div></div>
    <div class="card"><h2>Артикули</h2><div class="tblwrap"><table class="tbl"><thead><tr><th>Продукт</th><th>Размер</th><th>Бр.</th><th>Цена</th><th>Сума</th></tr></thead><tbody>${o.items.map((i) => `<tr><td><a href="#/products/${i.id}">${esc(i.name)}</a></td><td>${esc(i.size) || "—"}</td><td>${i.qty}</td><td>${eur(i.price)}</td><td>${eur(i.price * i.qty)}</td></tr>`).join("")}</tbody></table></div></div>
    <div class="card noprint"><h2>Бележка на екипа</h2><textarea id="sn" placeholder="Вътрешна бележка (клиентът не я вижда)">${esc(o.staff_note)}</textarea><div style="margin-top:10px"><button class="btn pri" id="snb">Запази бележката</button></div></div>`;
    $$("[data-st]").forEach((b) => (b.onclick = async () => {
      if (b.dataset.st === "cancelled" && !confirm("Да откажем ли поръчката? Количествата ще се върнат в наличността.")) return;
      const x = await api("PUT", "/orders/" + id, { status: b.dataset.st }); if (!x.ok) return toast(errMsg(x.data), true); toast("Статусът е променен"); draw(x.data.order);
    }));
    $("#snb").onclick = async () => { const x = await api("PUT", "/orders/" + id, { staff_note: $("#sn").value }); toast(x.ok ? "Бележката е запазена" : errMsg(x.data), !x.ok); };
    $("#prt").onclick = () => window.print();
  };
  draw(r.data.order);
}

/* ------------ чат ------------ */
VIEWS.chat = async (v, args) => {
  let cur = args[0] || null, lastMsg = 0, listData = CHATS;
  v.innerHTML = `<h1>Чат със клиенти</h1><p class="sub">Когато клиент пише на сайта, съобщението се появява тук. Отговорът ви се показва веднага в чата на клиента. Оставете тази страница отворена, за да чувате звук при ново съобщение.</p>
  <div class="chatwrap ${cur ? "thread-open" : ""}" id="cw"><div class="clist" id="cl"></div><div class="cthread" id="ct"></div></div>`;
  const drawList = (d) => {
    listData = d; const cl = $("#cl"); if (!cl) return;
    cl.innerHTML = d.chats.length ? d.chats.map((c) => `<a class="citem ${c.id === cur ? "on" : ""} ${c.status === "closed" ? "closed" : ""}" href="#/chat/${c.id}"><b><span>${c.lang === "bg" ? "🇧🇬" : "🇬🇧"} Посетител ${c.id.slice(0, 4)}</span>${c.unread ? `<span class="badge">${c.unread}</span>` : `<small>${ago(c.last_at)}</small>`}</b><span class="lt">${c.last_role === "staff" ? "Вие: " : ""}${esc(c.last_text || "")}</span></a>`).join("") : '<div class="empty">Още няма съобщения.</div>';
  };
  const bubble = (m) => `<div class="bub ${m.role}" data-id="${m.id}">${esc(m.text)}<small>${m.role === "bot" ? "Автоматичен отговор · " : m.role === "staff" ? esc(m.author) + " · " : ""}${tm(m.created_at)}</small></div>`;
  const openThread = async () => {
    const ct = $("#ct"); if (!cur) { ct.innerHTML = '<div class="empty">Изберете разговор отляво.</div>'; return; }
    const r = await api("GET", "/chats/" + cur); if (!r.ok) { ct.innerHTML = '<div class="empty">Разговорът не е намерен.</div>'; return; }
    const c = r.data.chat; lastMsg = r.data.msgs.reduce((a, m) => Math.max(a, m.id), 0);
    ct.innerHTML = `<div class="chead"><div><a href="#/chat" class="noprint" style="display:none" id="back">← Назад</a><b>Посетител ${c.id.slice(0, 4)}</b> <small>· ${c.lang === "bg" ? "български" : "английски"} · започнал ${dt(c.created_at)}${c.page ? ` · страница: <a href="${esc(c.page)}" target="_blank" rel="noopener">${esc(c.page.split("/").pop() || "начало")}</a>` : ""}</small></div><div class="row"><button class="btn sm" id="cst">${c.status === "closed" ? "Отвори отново" : "Приключи разговора"}</button>${ME.role === "owner" ? '<button class="btn sm bad" id="cdel">Изтрий</button>' : ""}</div></div>
    <div class="cmsgs" id="cm">${r.data.msgs.map(bubble).join("")}</div>
    <div class="cform">${QUICK.length ? `<div class="quick">${QUICK.map((q, i) => `<button type="button" data-q="${i}">${esc(q.length > 38 ? q.slice(0, 38) + "…" : q)}</button>`).join("")}</div>` : ""}<textarea id="cr" placeholder="Напишете отговор… (Enter за изпращане, Shift+Enter за нов ред)"></textarea><button class="btn pri" id="cs">Изпрати</button></div>`;
    const cm = $("#cm"); cm.scrollTop = cm.scrollHeight;
    const send = async () => { const t = $("#cr").value.trim(); if (!t) return; $("#cs").disabled = true; const x = await api("POST", `/chats/${cur}/reply`, { text: t }); $("#cs").disabled = false; if (!x.ok) return toast(errMsg(x.data), true); $("#cr").value = ""; await pollThread(); };
    $("#cs").onclick = send; $("#cr").onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } };
    $$(".quick button").forEach((b) => (b.onclick = () => { $("#cr").value = QUICK[b.dataset.q]; $("#cr").focus(); }));
    $("#cst").onclick = async () => { await api("POST", `/chats/${cur}/status`, { status: c.status === "closed" ? "open" : "closed" }); toast("Готово"); globalPoll(); openThread(); };
    if ($("#cdel")) $("#cdel").onclick = async () => { if (!confirm("Да изтрием ли целия разговор?")) return; await api("DELETE", "/chats/" + cur); location.hash = "#/chat"; };
    if (window.innerWidth < 900) { const b = $("#back"); b.style.display = "inline"; b.style.marginRight = "10px"; }
  };
  const pollThread = async () => {
    if (!cur || !$("#cm")) return;
    const r = await api("GET", `/chats/${cur}?after=${lastMsg}`); if (!r.ok || !r.data.msgs.length) return;
    const cm = $("#cm"), atEnd = cm.scrollHeight - cm.scrollTop - cm.clientHeight < 80;
    r.data.msgs.forEach((m) => { if (!cm.querySelector(`[data-id="${m.id}"]`)) cm.insertAdjacentHTML("beforeend", bubble(m)); lastMsg = Math.max(lastMsg, m.id); });
    if (atEnd) cm.scrollTop = cm.scrollHeight;
  };
  window.__onChats = (d) => { drawList(d); };
  if (listData) drawList(listData); else { const r = await api("GET", "/chats"); drawList(r.data); }
  await openThread();
  every(3000, pollThread);
};

/* ------------ снимки: намаляване и качване ------------ */
async function prepImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("type");
  const bmp = await createImageBitmap(file);
  const sc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  let blob = await new Promise((r) => c.toBlob(r, "image/webp", 0.86));
  if (!blob || blob.type !== "image/webp") blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.88));
  return blob;
}
async function uploadFile(file) {
  const blob = await prepImage(file);
  const r = await api("POST", "/upload", blob, { raw: true, type: blob.type });
  if (!r.ok) throw new Error(errMsg(r.data));
  return r.data.url;
}
const bg = (u) => `background-image:url('${esc(u)}')`;

/* ------------ продукти ------------ */
let pFilter = { q: "", c: "", s: "" };
VIEWS.products = async (v, args) => {
  if (args[0]) return productEdit(v, args[0]);
  const r = await api("GET", "/products"); META = r.data.meta; const all = r.data.products;
  const catLabel = (c) => (META.cats[c] ? META.cats[c].bg : c);
  const draw = () => {
    const q = pFilter.q.toLowerCase();
    const list = all.filter((p) => (!q || (p.name_bg + " " + p.name_en).toLowerCase().includes(q) || String(p.id) === q) && (!pFilter.c || p.c === pFilter.c) && (!pFilter.s || (pFilter.s === "hidden" ? p.hidden : pFilter.s === "out" ? p.soldout : !p.hidden)));
    $("#plist").innerHTML = list.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th></th><th>Продукт</th><th>Категория</th><th>Цена</th><th>Наличност</th><th></th></tr></thead><tbody>${list.map((p) => {
      const st = p.stock ? Object.values(p.stock).reduce((a, b) => a + b, 0) + " бр." : "не се следи";
      return `<tr class="click" onclick="location.hash='#/products/${p.id}'"><td><div class="thumb" style="${p.images[0] ? bg(p.images[0]) : "background-color:" + esc(p.tone)}"></div></td><td><b>${esc(p.name_bg || p.name_en)}</b><br><small>${esc(p.name_en)} · №${p.id}</small></td><td>${esc(catLabel(p.c))}</td><td><b>${eur(p.price)}</b>${p.old ? `<br><small style="text-decoration:line-through">${eur(p.old)}</small>` : ""}</td><td>${st}${p.soldout ? ' <span class="pill out">изчерпан</span>' : ""}${p.hidden ? ' <span class="pill hid">скрит</span>' : ""}</td><td><a class="btn sm" href="#/products/${p.id}">Редактирай</a></td></tr>`;
    }).join("")}</tbody></table></div>` : '<div class="empty">Няма продукти по тези критерии.</div>';
  };
  v.innerHTML = `<div class="row sp-b"><div><h1>Продукти</h1><p class="sub">${all.length} продукта. Кликнете върху продукт, за да смените цена, снимки, наличност или описание.</p></div><a class="btn pri" href="#/products/new">+ Нов продукт</a></div>
  <div class="row" style="margin-bottom:14px"><input type="search" id="pq" placeholder="Търсене по име…" value="${esc(pFilter.q)}" style="max-width:300px"><select id="pc" style="max-width:240px"><option value="">Всички категории</option>${META.catOrder.map((c) => `<option value="${c}" ${pFilter.c === c ? "selected" : ""}>${esc(catLabel(c))}</option>`).join("")}</select>
  <select id="ps" style="max-width:200px"><option value="">Всички</option><option value="visible" ${pFilter.s === "visible" ? "selected" : ""}>Само видимите</option><option value="hidden" ${pFilter.s === "hidden" ? "selected" : ""}>Скритите</option><option value="out" ${pFilter.s === "out" ? "selected" : ""}>Изчерпаните</option></select></div><div id="plist"></div>`;
  $("#pq").oninput = (e) => { pFilter.q = e.target.value; draw(); }; $("#pc").onchange = (e) => { pFilter.c = e.target.value; draw(); }; $("#ps").onchange = (e) => { pFilter.s = e.target.value; draw(); };
  draw();
};

async function productEdit(v, id) {
  if (!META) { const m = await api("GET", "/meta"); META = m.data.meta; }
  const isNew = id === "new"; let P;
  if (isNew) P = { g: "w", c: "bag", line: "archive", tone: "#d9cfc4", sz: "", price: "", old: "", tags: [], name_bg: "", name_en: "", color_bg: "", color_en: "", desc_bg: "", desc_en: "", images: [], stock: null, hidden: false };
  else { const r = await api("GET", "/products/" + id); if (!r.ok) { v.innerHTML = '<div class="card">Продуктът не е намерен.</div>'; return; } P = r.data.product; }
  const sizesOf = (sz) => (sz ? META.sizes[sz] || [] : [""]);
  const has = (t) => P.tags.includes(t);
  v.innerHTML = `<p><a href="#/products">← Всички продукти</a></p>
  <div class="row sp-b"><h1>${isNew ? "Нов продукт" : esc(P.name_bg || P.name_en)}</h1>${isNew ? "" : `<a class="btn" target="_blank" rel="noopener" href="/bg/product-${P.id}-${esc(P.slug)}.html">Виж в сайта ↗</a>`}</div>
  <div class="card"><h2>Основна информация</h2><div class="grid2">
    <label class="f"><span>Име на български *</span><input type="text" id="f_name_bg" value="${esc(P.name_bg)}"></label>
    <label class="f"><span>Име на английски</span><input type="text" id="f_name_en" value="${esc(P.name_en)}"><small>Ако го оставите празно, ще се показва българското.</small></label>
    <label class="f"><span>Цвят (български)</span><input type="text" id="f_color_bg" value="${esc(P.color_bg)}" placeholder="напр. Слонова кост"></label>
    <label class="f"><span>Цвят (английски)</span><input type="text" id="f_color_en" value="${esc(P.color_en)}" placeholder="e.g. Ivory"></label>
    <label class="f"><span>Категория</span><select id="f_c">${Object.entries(META.groups).map(([g, cs]) => `<optgroup label="${esc(META.groupLabels[g].bg)}">${cs.map((c) => `<option value="${c}" ${P.c === c ? "selected" : ""}>${esc(META.cats[c].bg)}</option>`).join("")}</optgroup>`).join("")}</select></label>
    <label class="f"><span>За кого е</span><select id="f_g"><option value="w" ${P.g === "w" ? "selected" : ""}>Жени</option><option value="m" ${P.g === "m" ? "selected" : ""}>Мъже</option></select></label>
    <label class="f"><span>Линия</span><select id="f_line">${Object.entries(META.lines).map(([k, l]) => `<option value="${k}" ${P.line === k ? "selected" : ""}>${esc(l.bg)}</option>`).join("")}</select></label>
    <label class="f"><span>Цвят на фона докато няма снимка</span><input type="color" id="f_tone" value="${esc(P.tone)}" style="height:42px;padding:3px"></label></div></div>
  <div class="card"><h2>Цена</h2><div class="grid2"><label class="f"><span>Цена (€) *</span><input type="number" id="f_price" min="0" step="0.01" value="${esc(P.price)}"></label>
    <label class="f"><span>Стара цена (€), ако има намаление</span><input type="number" id="f_old" min="0" step="0.01" value="${P.old || ""}"><small>Стара цена по-висока от цената показва продукта като намален. Оставете празно, ако няма намаление.</small></label></div></div>
  <div class="card"><h2>Снимки</h2><p class="mute" style="margin-top:0">Първата снимка е главната. Най-добре са снимки в портретна ориентация. Големите снимки се намаляват автоматично.</p><div class="imgs" id="imgs"></div>
    <div class="drop" id="drop"><b>Плъзнете снимки тук</b> или натиснете, за да изберете<input type="file" id="file" accept="image/jpeg,image/png,image/webp" multiple hidden></div><p id="upmsg" class="mute"></p></div>
  <div class="card"><h2>Размери и наличност</h2><label class="f"><span>Вид размери</span><select id="f_sz">${Object.entries(META.sizeSets).map(([k, l]) => `<option value="${k}" ${P.sz === k ? "selected" : ""}>${esc(l.bg)}</option>`).join("")}</select></label>
    <label class="chk"><input type="checkbox" id="f_track" ${P.stock ? "checked" : ""}> Следи наличността (при поръчка количеството намалява автоматично)</label><div id="stockbox" class="row" style="margin-top:10px"></div>
    <p class="mute" id="stocknote"></p></div>
  <div class="card"><h2>Описание</h2><div class="grid2"><label class="f"><span>Описание на български</span><textarea id="f_desc_bg" rows="5">${esc(P.desc_bg)}</textarea></label><label class="f"><span>Описание на английски</span><textarea id="f_desc_en" rows="5">${esc(P.desc_en)}</textarea></label></div><small>Описанието помага и на търсачките (Google). Пишете с естествени изречения.</small></div>
  <div class="card"><h2>Показване в магазина</h2>
    <label class="chk"><input type="checkbox" data-tag="new" ${has("new") ? "checked" : ""}> Покажи в „Нови“</label>
    <label class="chk"><input type="checkbox" data-tag="feat" ${has("feat") ? "checked" : ""}> Покажи в „Избрани“ (акцент)</label>
    <label class="chk"><input type="checkbox" data-tag="gift" ${has("gift") ? "checked" : ""}> Покажи в „Подаръци“</label>
    <label class="chk"><input type="checkbox" data-tag="home" ${has("home") ? "checked" : ""}> Покажи в „Колекция“ на началната страница (показват се първите 4)</label>
    <label class="chk"><input type="checkbox" id="f_hidden" ${P.hidden ? "checked" : ""}> <b>Скрий продукта от магазина</b> (не се показва и не може да се поръча)</label></div>
  <p class="err" id="perr"></p><div class="row"><button class="btn pri" id="psave">${isNew ? "Създай продукта" : "Запази промените"}</button>${isNew ? "" : '<button class="btn bad" id="pdel">Изтрий продукта</button>'}</div>`;

  const drawImgs = () => {
    $("#imgs").innerHTML = P.images.map((u, i) => `<div class="imgbox"><div class="im" style="${bg(u)}">${i === 0 ? "<i>главна</i>" : ""}</div><div class="ctl"><button type="button" data-m="-1" data-i="${i}" title="Премести наляво">←</button><button type="button" data-m="1" data-i="${i}" title="Премести надясно">→</button><button type="button" data-x="${i}" title="Премахни">✕</button></div></div>`).join("") || '<p class="mute">Още няма снимки. Продуктът се показва с цветен фон.</p>';
  };
  const drawStock = () => {
    const sz = $("#f_sz").value, track = $("#f_track").checked, box = $("#stockbox"); const cur = P.stock || {};
    box.innerHTML = track ? sizesOf(sz).map((s) => `<label class="f" style="width:96px;margin:0"><span>${s ? esc(s) : "Брой"}</span><input type="number" min="0" step="1" data-sz="${esc(s)}" value="${cur[s] ?? 0}"></label>`).join("") : "";
    $("#stocknote").textContent = track ? "Размер с 0 бр. се показва като изчерпан. Ако всички са 0, продуктът е „Изчерпан“." : "Наличността не се следи: продуктът винаги може да се поръча.";
  };
  const readStock = () => { if (!$("#f_track").checked) return null; const s = {}; $$("[data-sz]").forEach((i) => (s[i.dataset.sz] = Math.max(0, parseInt(i.value, 10) || 0))); return s; };
  drawImgs(); drawStock();
  $("#f_sz").onchange = () => { P.stock = readStock(); drawStock(); }; $("#f_track").onchange = drawStock;
  $("#imgs").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.x !== undefined) P.images.splice(+b.dataset.x, 1);
    else { const i = +b.dataset.i, j = i + +b.dataset.m; if (j < 0 || j >= P.images.length) return; [P.images[i], P.images[j]] = [P.images[j], P.images[i]]; }
    drawImgs();
  };
  const addFiles = async (files) => {
    const list = [...files].slice(0, 8 - P.images.length); if (!list.length) return toast("Най-много 8 снимки", true);
    for (let i = 0; i < list.length; i++) {
      $("#upmsg").textContent = `Качване на снимка ${i + 1} от ${list.length}…`;
      try { P.images.push(await uploadFile(list[i])); drawImgs(); } catch (e) { toast(e.message === "type" ? ERR.type : e.message, true); }
    }
    $("#upmsg").textContent = "Снимките са качени. Натиснете „Запази“, за да ги запазите към продукта.";
  };
  const drop = $("#drop"); drop.onclick = () => $("#file").click(); $("#file").onchange = (e) => { addFiles(e.target.files); e.target.value = ""; };
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add("over"); }; drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove("over"); addFiles(e.dataTransfer.files); };

  $("#psave").onclick = async () => {
    const body = { name_bg: $("#f_name_bg").value.trim(), name_en: $("#f_name_en").value.trim(), color_bg: $("#f_color_bg").value.trim(), color_en: $("#f_color_en").value.trim(),
      c: $("#f_c").value, g: $("#f_g").value, line: $("#f_line").value, tone: $("#f_tone").value, price: parseFloat($("#f_price").value) || 0, old: parseFloat($("#f_old").value) || 0,
      images: P.images, sz: $("#f_sz").value, stock: readStock(), desc_bg: $("#f_desc_bg").value.trim(), desc_en: $("#f_desc_en").value.trim(),
      tags: $$("[data-tag]").filter((c) => c.checked).map((c) => c.dataset.tag), hidden: $("#f_hidden").checked };
    $("#perr").textContent = "";
    if (!body.name_bg && !body.name_en) { $("#perr").textContent = "Въведете име на продукта."; return; }
    if (!body.price) { $("#perr").textContent = "Въведете цена."; return; }
    $("#psave").disabled = true;
    const r = isNew ? await api("POST", "/products", body) : await api("PUT", "/products/" + id, body);
    $("#psave").disabled = false;
    if (!r.ok) { $("#perr").textContent = errMsg(r.data); return; }
    toast("Запазено ✓"); if (isNew) location.hash = "#/products/" + r.data.product.id; else { P = r.data.product; $("h1").textContent = P.name_bg || P.name_en; }
  };
  if ($("#pdel")) $("#pdel").onclick = async () => { if (!confirm("Сигурни ли сте? Продуктът ще бъде изтрит завинаги. Ако не искате да го показвате, по-добре го скрийте.")) return; const r = await api("DELETE", "/products/" + id); if (r.ok) { toast("Изтрито"); location.hash = "#/products"; } };
}

/* ------------ запитвания ------------ */
let inqType = "";
VIEWS.inquiries = async (v) => {
  const load = async () => {
    const r = await api("GET", "/inquiries?type=" + inqType); const list = r.data.inquiries || [];
    $("#itabs").innerHTML = [["", "Всички"], ["contact", "Контакт"], ["book-appointment", "Запазени часове"], ["online-stylist", "Онлайн стилист"], ["newsletter", "Абонати за бюлетин"]].map(([k, l]) => `<a class="chip ${inqType === k ? "on" : ""}" href="#" data-t="${k}">${l}</a>`).join("");
    $("#ilist").innerHTML = (inqType === "newsletter" ? '<p><a class="btn" href="/api/admin/inquiries/export.csv">⬇ Свали списъка (CSV за Excel)</a></p>' : "") + (list.length ? list.map((q) => `<div class="card" data-id="${q.id}"><div class="row sp-b"><b>${TYPES[q.type] || q.type} <span class="pill ${q.status === "new" ? "new" : "done"}">${q.status === "new" ? "Ново" : "Обработено"}</span></b><small>${dt(q.created_at)}</small></div><dl class="kv" style="margin-top:10px">${Object.entries(q.data).map(([k, val]) => `<dt>${esc(k)}</dt><dd>${esc(val)}</dd>`).join("")}</dl>${q.type === "newsletter" ? "" : `<label class="f" style="margin-top:12px"><span>Бележка</span><input type="text" data-note value="${esc(q.note)}"></label><div class="row"><button class="btn sm ${q.status === "new" ? "ok" : ""}" data-done>${q.status === "new" ? "Маркирай като обработено" : "Върни като ново"}</button><button class="btn sm" data-save>Запази бележката</button>${q.data.email ? `<a class="btn sm" href="mailto:${esc(q.data.email)}">Отговори по имейл</a>` : ""}<button class="btn sm bad" data-del>Изтрий</button></div>`}</div>`).join("") : '<div class="empty">Няма записи.</div>');
  };
  v.innerHTML = '<h1>Запитвания</h1><p class="sub">Съобщения от формулярите на сайта (контакт, запазване на час, онлайн стилист) и абонати за бюлетина.</p><div class="chips" id="itabs"></div><div id="ilist"></div>';
  $("#itabs").onclick = (e) => { const a = e.target.closest("a[data-t]"); if (!a) return; e.preventDefault(); inqType = a.dataset.t; load(); };
  $("#ilist").onclick = async (e) => {
    const card = e.target.closest(".card[data-id]"); if (!card) return; const id = card.dataset.id; const note = card.querySelector("[data-note]");
    if (e.target.closest("[data-done]")) { await api("PUT", "/inquiries/" + id, { status: e.target.closest("[data-done]").textContent.includes("Върни") ? "new" : "done", note: note ? note.value : undefined }); load(); globalPoll(true); }
    else if (e.target.closest("[data-save]")) { await api("PUT", "/inquiries/" + id, { note: note.value }); toast("Запазено ✓"); }
    else if (e.target.closest("[data-del]")) { if (confirm("Да изтрием ли записа?")) { await api("DELETE", "/inquiries/" + id); load(); } }
  };
  await load();
};

/* ------------ текстове на страниците ------------ */
VIEWS.pages = async (v, args) => {
  if (args[1]) return pageEdit(v, args[0], args[1]);
  const r = await api("GET", "/pages"); const ed = new Set((r.data.edited || []).map((e) => e.lang + "/" + e.slug));
  v.innerHTML = `<h1>Текстове на страниците</h1><p class="sub">Тук сменяте текстовете на информационните страници (доставка, връщане, ЧЗВ, контакти и т.н.) на български и на английски. Промените се виждат на сайта веднага.</p>
  <div class="tblwrap"><table class="tbl"><thead><tr><th>Страница</th><th>Български</th><th>Английски</th></tr></thead><tbody>${r.data.slugs.map((s) => `<tr><td><b>${esc(PAGE_NAMES[s] || s)}</b></td>${["bg", "en"].map((l) => `<td><a class="btn sm" href="#/pages/${l}/${s}">Редактирай</a> ${ed.has(l + "/" + s) ? '<span class="pill done">променена</span>' : '<span class="mute">оригинал</span>'}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
};
async function pageEdit(v, lang, slug) {
  const r = await api("GET", `/pages/${lang}/${slug}`); if (!r.ok) { v.innerHTML = '<div class="card">Страницата не е намерена.</div>'; return; }
  const P = r.data.page, faqMode = /<details/i.test(r.data.base.html);
  let sourceMode = false;
  v.innerHTML = `<p><a href="#/pages">← Всички страници</a></p><div class="row sp-b"><div><h1>${esc(PAGE_NAMES[slug] || slug)} · ${lang === "bg" ? "български" : "английски"}</h1><p class="sub">${r.data.edited ? "Тази страница е променена от вас." : "Показва се оригиналният текст."}</p></div><div class="row"><a class="btn" target="_blank" rel="noopener" href="/${lang}/${slug}.html">Виж в сайта ↗</a><a class="btn" href="#/pages/${lang === "bg" ? "en" : "bg"}/${slug}">${lang === "bg" ? "Английската версия" : "Българската версия"}</a></div></div>
  ${r.data.hasForm ? '<div class="note">Тази страница съдържа формуляр. Можете да сменяте текстовете около него, но формулярът трябва да остане.</div>' : ""}
  <div class="card"><h2>Текст</h2>${faqMode ? '<div id="faq"></div><button class="btn" id="addqa">+ Добави въпрос</button>' : `<div class="tools noprint"><button data-c="bold"><b>Ж</b> получер</button><button data-c="italic"><i>К</i> курсив</button><button data-b="h2">Заглавие</button><button data-b="h3">Подзаглавие</button><button data-b="p">Нормален текст</button><button data-c="insertUnorderedList">• Списък</button><button data-link>🔗 Връзка</button><button data-c="removeFormat">Изчисти форматирането</button><button id="srcb" style="margin-left:auto">Покажи HTML код</button></div><div class="rte" id="rte" contenteditable="true">${P.html}</div><textarea id="src" style="display:none;min-height:340px;font-family:monospace"></textarea>`}</div>
  <div class="card"><h2>За търсачките (Google)</h2><label class="f"><span>Заглавие на страницата</span><input type="text" id="pt" value="${esc(P.title)}" maxlength="160"><small>Показва се в раздела на браузъра и в резултатите на Google.</small></label><label class="f"><span>Кратко описание</span><textarea id="pd" rows="2" maxlength="320">${esc(P.description)}</textarea></label></div>
  <p class="err" id="perr"></p><div class="row"><button class="btn pri" id="psv">Запази</button>${r.data.edited ? '<button class="btn bad" id="prev">Върни оригиналния текст</button>' : ""}</div>`;
  let faq = null;
  if (faqMode) {
    const doc = new DOMParser().parseFromString("<div id=r>" + P.html + "</div>", "text/html").getElementById("r"); const wrap = doc.querySelector(".faq");
    let head = "", tail = ""; let seen = false;
    [...doc.childNodes].forEach((n) => { if (n === wrap) seen = true; else if (!seen) head += n.outerHTML || n.textContent; else tail += n.outerHTML || n.textContent; });
    const items = [...doc.querySelectorAll("details")].map((d) => ({ q: d.querySelector("summary").textContent, a: [...d.childNodes].filter((n) => n.nodeName !== "SUMMARY").map((n) => n.outerHTML || n.textContent).join("").replace(/^<p>([\s\S]*)<\/p>$/, "$1") }));
    faq = { head, tail, items };
    const drawFaq = () => {
      $("#faq").innerHTML = faq.items.map((it, i) => `<div class="qa" data-i="${i}"><label class="f"><span>Въпрос</span><input type="text" data-q value="${esc(it.q)}"></label><span style="font-size:13.5px;font-weight:600">Отговор</span><div class="rte" data-a contenteditable="true" style="min-height:70px">${it.a}</div><div class="row" style="margin-top:8px"><button class="btn sm" data-up>↑</button><button class="btn sm" data-down>↓</button><button class="btn sm bad" data-rm>Премахни</button></div></div>`).join("");
    };
    const sync = () => $$(".qa").forEach((el) => { const i = +el.dataset.i; faq.items[i].q = el.querySelector("[data-q]").value; faq.items[i].a = el.querySelector("[data-a]").innerHTML; });
    drawFaq();
    $("#addqa").onclick = () => { sync(); faq.items.push({ q: "", a: "" }); drawFaq(); };
    $("#faq").onclick = (e) => { const el = e.target.closest(".qa"); if (!el) return; const i = +el.dataset.i; sync();
      if (e.target.closest("[data-rm]")) { if (confirm("Да премахнем ли този въпрос?")) faq.items.splice(i, 1); }
      else if (e.target.closest("[data-up]") && i > 0) [faq.items[i - 1], faq.items[i]] = [faq.items[i], faq.items[i - 1]];
      else if (e.target.closest("[data-down]") && i < faq.items.length - 1) [faq.items[i + 1], faq.items[i]] = [faq.items[i], faq.items[i + 1]];
      drawFaq(); };
  } else {
    $$(".tools [data-c]").forEach((b) => (b.onmousedown = (e) => { e.preventDefault(); document.execCommand(b.dataset.c, false, null); }));
    $$(".tools [data-b]").forEach((b) => (b.onmousedown = (e) => { e.preventDefault(); document.execCommand("formatBlock", false, b.dataset.b); }));
    $(".tools [data-link]").onmousedown = (e) => { e.preventDefault(); const u = prompt("Адрес на връзката (напр. https://… или contact.html):"); if (u) document.execCommand("createLink", false, u); };
    $("#srcb").onclick = () => { sourceMode = !sourceMode; if (sourceMode) { $("#src").value = $("#rte").innerHTML; $("#rte").style.display = "none"; $("#src").style.display = "block"; $("#srcb").textContent = "Покажи редактора"; } else { $("#rte").innerHTML = $("#src").value; $("#src").style.display = "none"; $("#rte").style.display = ""; $("#srcb").textContent = "Покажи HTML код"; } };
  }
  const collect = () => {
    if (!faqMode) return sourceMode ? $("#src").value : $("#rte").innerHTML;
    $$(".qa").forEach((el) => { const i = +el.dataset.i; faq.items[i].q = el.querySelector("[data-q]").value; faq.items[i].a = el.querySelector("[data-a]").innerHTML; });
    const wrapA = (a) => (/^\s*<(p|ul|ol|div|table)/i.test(a) ? a : `<p>${a}</p>`);
    return faq.head + '<div class="faq">' + faq.items.filter((i) => i.q.trim()).map((i) => `<details><summary>${esc(i.q.trim())}</summary>${wrapA(i.a.trim())}</details>`).join("") + "</div>" + faq.tail;
  };
  $("#psv").onclick = async () => { $("#perr").textContent = ""; const x = await api("PUT", `/pages/${lang}/${slug}`, { html: collect(), title: $("#pt").value, description: $("#pd").value }); if (!x.ok) { $("#perr").textContent = errMsg(x.data); return; } toast("Запазено. Промяната е на сайта ✓"); };
  if ($("#prev")) $("#prev").onclick = async () => { if (!confirm("Да върнем оригиналния текст? Вашите промени по тази страница ще се загубят.")) return; await api("DELETE", `/pages/${lang}/${slug}`); toast("Върнат е оригиналът"); route(); };
}

/* ------------ настройки (собственик) ------------ */
VIEWS.settings = async (v) => {
  const r = await api("GET", "/settings"); if (!r.ok) { v.innerHTML = '<div class="card">Нямате достъп.</div>'; return; }
  const S = r.data.settings; const slots = { ...(S.slots || {}) };
  const ship = S.shipping || { price: 8, freeOver: 300 }, ann = S.announce || {}, pay = S.pay || ["cod"], bank = S.bank || {}, bot = S.bot || { enabled: true };
  v.innerHTML = `<h1>Настройки</h1><p class="sub">Общи настройки на магазина. Не забравяйте да натиснете „Запази“ най-отдолу.</p>
  <div class="card"><h2>Доставка</h2><div class="grid2"><label class="f"><span>Цена на доставката (€)</span><input type="number" id="s_ship" min="0" step="0.5" value="${ship.price}"></label><label class="f"><span>Безплатна доставка над (€)</span><input type="number" id="s_free" min="0" step="1" value="${ship.freeOver}"><small>Сложете 0, ако не искате безплатна доставка.</small></label></div></div>
  <div class="card"><h2>Начини на плащане</h2><label class="chk"><input type="checkbox" id="s_cod" ${pay.includes("cod") ? "checked" : ""}> Наложен платеж</label><label class="chk"><input type="checkbox" id="s_bank" ${pay.includes("bank") ? "checked" : ""}> Банков превод</label>
  <div class="grid2" style="margin-top:12px"><label class="f"><span>Данни за превод (български)</span><textarea id="s_bank_bg" rows="4" placeholder="Получател, IBAN, банка">${esc(bank.bg || "")}</textarea></label><label class="f"><span>Данни за превод (английски)</span><textarea id="s_bank_en" rows="4">${esc(bank.en || "")}</textarea></label></div><small>Тези данни се показват на клиента след поръчка с банков превод. Плащане с карта онлайн не е включено.</small></div>
  <div class="card"><h2>Обява най-горе на сайта</h2><label class="chk"><input type="checkbox" id="s_ann" ${ann.enabled ? "checked" : ""}> Показвай обявата</label><div class="grid2" style="margin-top:10px"><label class="f"><span>Текст (български)</span><input type="text" id="s_ann_bg" maxlength="200" value="${esc(ann.bg || "")}"></label><label class="f"><span>Текст (английски)</span><input type="text" id="s_ann_en" maxlength="200" value="${esc(ann.en || "")}"></label></div></div>
  <div class="card"><h2>Чат</h2><label class="chk"><input type="checkbox" id="s_bot" ${bot.enabled !== false ? "checked" : ""}> Автоматичен помощник отговаря на често задавани въпроси, докато колега не се включи</label>
  <label class="f" style="margin-top:12px"><span>Бързи отговори за чата (по един на ред)</span><textarea id="s_quick" rows="5">${esc((S.quick || []).join("\n"))}</textarea></label></div>
  <div class="card"><h2>Снимки на началната страница</h2><p class="mute" style="margin-top:0">Докато няма качена снимка, се показва цветен фон. Препоръчително: широки снимки за най-горната, портретни за плочките.</p><div class="slotgrid" id="slots"></div></div>
  <div class="card"><h2>Известия извън панела</h2><p>За известия на телефона при нова поръчка, запитване или съобщение в чата могат да се включат Telegram известия (виж README, стъпка „Известия“). Те не изискват отваряне на панела.</p></div>
  <p class="err" id="serr"></p><button class="btn pri" id="ssave">Запази настройките</button>`;
  const drawSlots = () => { $("#slots").innerHTML = r.data.slotKeys.map((k) => `<div class="slot"><b style="font-size:13.5px">${esc(SLOT_NAMES[k] || k)}</b><div class="im" style="${slots[k] ? bg(slots[k]) : ""}"></div><div class="row"><button class="btn sm" data-up="${k}">${slots[k] ? "Смени" : "Качи снимка"}</button>${slots[k] ? `<button class="btn sm bad" data-rm="${k}">Махни</button>` : ""}</div></div>`).join(""); };
  drawSlots();
  $("#slots").onclick = (e) => {
    const rm = e.target.closest("[data-rm]"); if (rm) { delete slots[rm.dataset.rm]; drawSlots(); return; }
    const up = e.target.closest("[data-up]"); if (!up) return;
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/jpeg,image/png,image/webp";
    inp.onchange = async () => { if (!inp.files[0]) return; toast("Качване…"); try { slots[up.dataset.up] = await uploadFile(inp.files[0]); drawSlots(); toast("Снимката е качена. Натиснете „Запази“."); } catch (x) { toast(x.message === "type" ? ERR.type : x.message, true); } };
    inp.click();
  };
  $("#ssave").onclick = async () => {
    const pays = [$("#s_cod").checked && "cod", $("#s_bank").checked && "bank"].filter(Boolean);
    if (!pays.length) { $("#serr").textContent = "Изберете поне един начин на плащане."; return; } $("#serr").textContent = "";
    const body = { shipping: { price: +$("#s_ship").value || 0, freeOver: +$("#s_free").value || 0 }, pay: pays, bank: { bg: $("#s_bank_bg").value, en: $("#s_bank_en").value },
      announce: { enabled: $("#s_ann").checked, bg: $("#s_ann_bg").value, en: $("#s_ann_en").value }, bot: { enabled: $("#s_bot").checked },
      quick: $("#s_quick").value.split("\n").map((x) => x.trim()).filter(Boolean), slots };
    const x = await api("PUT", "/settings", body); if (!x.ok) { $("#serr").textContent = errMsg(x.data); return; } QUICK = body.quick; toast("Настройките са запазени ✓");
  };
};

/* ------------ екип (собственик) ------------ */
VIEWS.team = async (v) => {
  const load = async () => {
    const r = await api("GET", "/users"); if (!r.ok) { v.innerHTML = '<div class="card">Нямате достъп.</div>'; return; }
    $("#ulist").innerHTML = `<div class="tblwrap"><table class="tbl"><thead><tr><th>Име</th><th>Потребител</th><th>Роля</th><th>Последен вход</th><th></th></tr></thead><tbody>${r.data.users.map((u) => `<tr><td><b>${esc(u.name)}</b> ${u.active ? "" : '<span class="pill hid">спрян</span>'}</td><td>${esc(u.username)}</td><td>${u.role === "owner" ? "Собственик" : "Служител"}</td><td>${dt(u.last_login)}</td><td class="row"><button class="btn sm" data-pw="${u.id}">Нова парола</button><button class="btn sm" data-tg="${u.id}" data-a="${u.active}" data-r="${u.role}" data-n="${esc(u.name)}">${u.active ? "Спри достъпа" : "Върни достъпа"}</button><button class="btn sm" data-role="${u.id}" data-r="${u.role}" data-n="${esc(u.name)}">${u.role === "owner" ? "Направи служител" : "Направи собственик"}</button><button class="btn sm bad" data-del="${u.id}">Изтрий</button></td></tr>`).join("")}</tbody></table></div>`;
  };
  v.innerHTML = `<h1>Екип</h1><p class="sub"><b>Служителите</b> виждат поръчки, чат, продукти, запитвания и текстове. <b>Собствениците</b> имат достъп и до настройките и екипа.</p>
  <div class="card"><h2>Нов служител</h2><form id="uf"><div class="grid3"><label class="f"><span>Име</span><input type="text" name="name" required></label><label class="f"><span>Потребителско име</span><input type="text" name="username" required autocapitalize="none" pattern="[a-zA-Z0-9._-]{3,40}"><small>Латински букви и цифри, поне 3.</small></label><label class="f"><span>Парола (поне 8 символа)</span><input type="text" name="password" required minlength="8"></label></div>
  <label class="chk"><input type="checkbox" name="owner"> Собственик (пълен достъп)</label><p class="err" id="uerr"></p><button class="btn pri" type="submit">Добави</button></form></div><div id="ulist"></div>`;
  $("#uf").onsubmit = async (e) => { e.preventDefault(); const f = new FormData(e.target); const r = await api("POST", "/users", { name: f.get("name"), username: f.get("username"), password: f.get("password"), role: f.get("owner") ? "owner" : "staff" }); if (!r.ok) { $("#uerr").textContent = errMsg(r.data); return; } $("#uerr").textContent = ""; e.target.reset(); toast("Служителят е добавен ✓"); load(); };
  $("#ulist").onclick = async (e) => {
    const b = e.target.closest("button"); if (!b) return; let r;
    if (b.dataset.pw) { const p = prompt("Нова парола (поне 8 символа):"); if (!p) return; r = await api("PUT", "/users/" + b.dataset.pw, { password: p }); }
    else if (b.dataset.tg) r = await api("PUT", "/users/" + b.dataset.tg, { active: b.dataset.a !== "1" });
    else if (b.dataset.role) r = await api("PUT", "/users/" + b.dataset.role, { role: b.dataset.r === "owner" ? "staff" : "owner" });
    else if (b.dataset.del) { if (!confirm("Да изтрием ли този профил?")) return; r = await api("DELETE", "/users/" + b.dataset.del); }
    if (r) { toast(r.ok ? "Готово ✓" : errMsg(r.data), !r.ok); load(); }
  };
  await load();
};

/* ------------ моят профил ------------ */
VIEWS.account = async (v) => {
  v.innerHTML = `<h1>Моят профил</h1><p class="sub">${esc(ME.name)} · ${esc(ME.username)} · ${ME.role === "owner" ? "собственик" : "служител"}</p><div class="card" style="max-width:480px"><h2>Смяна на парола</h2><form id="pf"><label class="f"><span>Сегашна парола</span><input type="password" name="old" autocomplete="current-password" required></label><label class="f"><span>Нова парола (поне 8 символа)</span><input type="password" name="new" autocomplete="new-password" minlength="8" required></label><p class="err" id="perr"></p><button class="btn pri" type="submit">Смени паролата</button></form></div>`;
  $("#pf").onsubmit = async (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const r = await api("POST", "/password", f); if (!r.ok) { $("#perr").textContent = errMsg(r.data); return; } $("#perr").textContent = ""; e.target.reset(); toast("Паролата е сменена ✓"); };
};

/* ------------ старт ------------ */
async function boot() {
  try {
    const r = await api("GET", "/me", undefined, { noAuth: true });
    if (!r.ok) return showLogin();
    ME = r.data.user; QUICK = r.data.quick || [];
    shell(); startGlobal(); route();
  } catch (e) { showLogin(); }
}
boot();
})();
