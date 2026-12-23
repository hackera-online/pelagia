(async function () {
  /* Езикът идва от <html lang>, текстовете и продуктите от assets/js/i18n/<lang>.js */
  const LANG = document.documentElement.lang === "bg" ? "bg" : "en";
  const S = window.SHOP, U = window.UI;
  const ASSET = "../assets/";
  /* ---------- Данни от сървъра (админ панела) + настройки ---------- */
  const CFG = { shipping: { price: 8, freeOver: 300 }, announce: "", bot: true, bank: "", pay: ["cod"], slots: {}, api: false };
  const EX = LANG === "bg" ? {
    soldOut: "Изчерпан", coTitle: "Поръчка", coName: "Име и фамилия", coPhone: "Телефон", coEmail: "Имейл", coCity: "Град", coAddr: "Адрес за доставка",
    coNote: "Бележка (по желание)", coPay: "Плащане", payCod: "Наложен платеж", payBank: "Банков превод", coSub: "Междинна сума", coShip: "Доставка",
    coFree: "Безплатна", coTotal: "Общо", coSend: "Изпрати поръчката", coSending: "Изпращане…", coThanks: "Благодарим ви! Поръчка",
    coThanks2: "Получихме я и ще се свържем с вас скоро за потвърждение.", coBank: "Данни за банков превод", coBack: "Продължи с пазаруването",
    coErr: "Не успяхме да изпратим поръчката. Проверете данните или се свържете с нас.", coStock: "Някои артикули вече не са налични в заявеното количество.",
    coReq: "Моля, попълнете име, телефон, имейл и адрес.", noShop: "Поръчките онлайн не са налични в момента. Моля, свържете се с нас.",
    acc: "Клиентските профили скоро ще бъдат налични. Засега можете да поръчате като гост.", formFail: "Не успяхме да изпратим съобщението. Моля, опитайте отново или ни пишете на имейл.",
    nlOk: "Благодарим ви! Абонирахте се.", nlBad: "Моля, въведете валиден имейл.", nlGo: "→",
    staffNote: "Колега от екипа е уведомен и ще ви отговори тук.", offNote: "Екипът ни не е на линия в момента. Оставете имейл през страницата за контакт и ще ви отговорим в следващия работен ден."
  } : {
    soldOut: "Sold out", coTitle: "Checkout", coName: "Full name", coPhone: "Phone", coEmail: "Email", coCity: "City", coAddr: "Delivery address",
    coNote: "Note (optional)", coPay: "Payment", payCod: "Cash on delivery", payBank: "Bank transfer", coSub: "Subtotal", coShip: "Delivery",
    coFree: "Free", coTotal: "Total", coSend: "Place order", coSending: "Sending…", coThanks: "Thank you! Order",
    coThanks2: "We received it and will contact you shortly to confirm.", coBank: "Bank transfer details", coBack: "Continue shopping",
    coErr: "We could not place the order. Please check the details or contact us.", coStock: "Some items are no longer available in the requested quantity.",
    coReq: "Please fill in name, phone, email and address.", noShop: "Online ordering is not available right now. Please contact us.",
    acc: "Customer accounts are coming soon. You can order as a guest.", formFail: "We could not send your message. Please try again or email us.",
    nlOk: "Thank you! You are subscribed.", nlBad: "Please enter a valid email.", nlGo: "→",
    staffNote: "A team member has been notified and will reply here.", offNote: "Our team is offline right now. Leave your email through the contact page and we will reply on the next working day."
  };
  async function loadCatalog() {
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 4000);
      const r = await fetch("/api/catalog?lang=" + LANG, { signal: ctl.signal });
      clearTimeout(to);
      if (!r.ok) return;
      const d = await r.json();
      if (!d || !Array.isArray(d.products)) return;
      S.products = d.products;
      if (Array.isArray(d.collection) && d.collection.length) S.collection = d.collection;
      const st = d.settings || {};
      CFG.shipping = st.shipping || CFG.shipping; CFG.announce = st.announce || ""; CFG.bot = st.bot !== false;
      CFG.pay = st.pay && st.pay.length ? st.pay : CFG.pay; CFG.slots = d.slots || {}; CFG.api = true;
    } catch (e) {}
  }
  await loadCatalog();
  function applySlots() {
    $$("[data-slot]").forEach(el => {
      const u = CFG.slots[el.dataset.slot];
      if (u) { el.style.backgroundImage = "url('" + u + "')"; el.classList.add("has-img"); }
    });
  }
  const ALL = S.products;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const eur = n => new Intl.NumberFormat(U.locale, { style: "currency", currency: "EUR", minimumFractionDigits: 0 }).format(n);
  const page = document.body.dataset.page || "home";
  const esc = t => t.replace(/&/g, "&amp;");
  const eh = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const byId = id => ALL.find(p => p.id === +id);
  const groupOf = c => Object.keys(S.groups).find(g => S.groups[g].includes(c));
  const sizeList = p => (p.sz ? S.sizes[p.sz] : []);
  const hasImg = p => !!(p.img && p.img[0]);
  const phc = p => (hasImg(p) ? " has-img" : "");
  const imgSt = (p, i = 0) => { const u = p.img && (p.img[i] || p.img[0]); return u ? ";background-image:url('" + u + "')" : ""; };
  const sizeOk = (p, i) => (p.avail ? p.avail[sizeList(p)[i]] !== false : (p.id * 7 + i * 3) % 5 !== 0);
  const gallery = p => hasImg(p)
    ? p.img.map((u, i) => `<div class="pdp-img ph has-img${i ? " back" : ""}" style="--tone:${p.tone};background-image:url('${u}')" role="img" aria-label="${eh(p.name)}"></div>`).join("")
    : `<div class="pdp-img ph" style="--tone:${p.tone}" role="img" aria-label="${eh(p.name)}"></div><div class="pdp-img ph back" style="--tone:${p.tone}" role="img" aria-label="${eh(p.name)}"></div>`;
  const priceHTML = p => p.old ? `<s>${eur(p.old)}</s> <b class="sale">${eur(p.price)}</b>` : eur(p.price);

  /* ---------- Header ---------- */
  const header = `
  <header class="site-header is-solid" id="header">
    <div class="hdr-row">
      <div class="hdr-left">
        <button class="hamburger" id="menuBtn" aria-label="${U.menu}" aria-controls="sideMenu" aria-expanded="false"><i></i><i></i><i></i></button>
        <div class="lang">
          <button class="lang-btn" id="langBtn" aria-haspopup="true" aria-expanded="false" aria-controls="langMenu" aria-label="${U.language}">${LANG.toUpperCase()} (€)</button>
          <ul class="lang-menu" id="langMenu">
            ${["en", "bg"].map(l => l === LANG
              ? `<li><span class="on" aria-current="true" lang="${l}">${l === "en" ? "English" : "Български"}</span></li>`
              : `<li><a href="${document.body.dataset.alt || "../" + l + "/index.html"}" data-base="${document.body.dataset.alt || "../" + l + "/index.html"}" hreflang="${l}" lang="${l}" data-lang="${l}">${l === "en" ? "English" : "Български"}</a></li>`).join("")}
          </ul>
        </div>
      </div>
      <a class="logo" href="index.html" aria-label="${S.brand} ${esc(S.tagline)}"><span class="logo-crown"><img src="${ASSET}img/crown.png" alt="" width="335" height="158"><i class="gem-spark" aria-hidden="true"></i></span><span class="logo-main">${S.brand}</span><span class="logo-sub">${esc(S.tagline)}</span></a>
      <div class="hdr-icons">
        <button aria-label="${U.search}" id="searchBtn" aria-expanded="false" aria-controls="searchPanel">${ico("search")}</button>
        <button aria-label="${U.favorites}" id="favBtn">${ico("heart")}<span class="cart-count" id="favCount"></span></button>
        <button aria-label="${U.cart}" id="cartBtn">${ico("bag")}<span class="cart-count" id="cartCount"></span></button>
      </div>
    </div>
    <div class="search-panel" id="searchPanel" role="search" aria-hidden="true">
      <div class="sp-top">
        <input id="searchInput" type="search" autocomplete="off" placeholder="${S.search.placeholder}" aria-label="${U.search}">
        <button id="searchClose" aria-label="${U.closeSearch}">×</button>
      </div>
      <div class="sp-body">
        <div class="sp-left" id="spLeft"></div>
        <div class="sp-right"><h4 id="spRightTitle"></h4><div class="sp-grid" id="spGrid"></div></div>
      </div>
    </div>
  </header>
  <div class="search-scrim" id="searchScrim"></div>
  <nav class="side-menu" id="sideMenu" aria-label="${U.mainMenu}" aria-hidden="true">
    <div class="sm-panel sm-root" id="smRoot">
      <div class="sm-top"><span></span><button id="smClose" aria-label="${U.closeMenu}">×</button></div>
      <ul class="sm-list">
        ${S.nav.map(n => S.mega[n.id] ? `<li><button data-open="${n.id}">${n.label}<span class="chev">›</span></button></li>` : `<li><a href="${n.href}">${n.label}</a></li>`).join("")}
      </ul>
      <div class="sm-foot"><a href="account.html">${U.account}</a><a href="boutiques.html">${U.boutiques}</a><a href="contact.html">${U.contact}</a></div>
    </div>
    ${S.nav.filter(n => S.mega[n.id]).map(n => `
    <div class="sm-panel sub" id="sm-${n.id}">
      <div class="sm-top"><button class="sm-back" data-back>${U.back}</button><button data-close aria-label="${U.closeMenu}">×</button></div>
      <h3 class="sm-title">${n.label}</h3>
      <ul class="sm-list"><li><a href="${n.href}">${U.viewAll}</a></li></ul>
      ${S.mega[n.id].map(col => `<div class="sm-group">${col[0] ? `<h4>${col[0]}</h4>` : ""}<ul class="sm-list">${col[1].map(l => `<li><a href="${l[1]}">${l[0]}</a></li>`).join("")}</ul></div>`).join("")}
    </div>`).join("")}
  </nav>`;

  /* ---------- Footer ---------- */
  const footer = `
  <footer class="site-footer">
    <div class="foot-top"><a href="#" class="to-top" id="toTop">${U.toTop}</a></div>
    <div class="foot-news"><label for="nl">${U.newsletter}</label>
      <div class="nl-wrap"><div class="nl-row"><input id="nl" type="email" placeholder="${U.email}" autocomplete="email"><button type="button" class="nl-btn" id="nlBtn" aria-label="OK">${EX.nlGo}</button></div><small id="nlMsg" class="nl-msg" role="status"></small></div>
      <div class="country"><span>${U.country}</span><small>${U.countryVal}</small></div></div>
    <div class="foot-cols">
      ${S.footer.map(c => `<div><h5>${c[0]}</h5><ul>${c[1].map(l => `<li><a href="${l[1]}">${l[0]}</a></li>`).join("")}</ul></div>`).join("")}
      <div><h5>${U.followUs}</h5><div class="socials"><a href="#" aria-label="Instagram">IG</a><a href="#" aria-label="Facebook">FB</a><a href="#" aria-label="TikTok">TT</a><a href="#" aria-label="X">X</a></div></div>
    </div>
    <div class="foot-bottom">Powered by <a href="https://hackera.online" target="_blank" rel="noopener" class="credit">Hackera Online</a> &nbsp; © 2026 ${S.brand}. ${U.rights}</div>
  </footer>
  <aside class="cart-drawer" id="drawer" aria-hidden="true">
    <div class="cd-head"><h3>${U.cart}</h3><button id="cdClose" aria-label="${U.close}">×</button></div>
    <div class="cd-items" id="cdItems"></div>
    <div class="cd-foot"><div class="cd-total"><span>${U.total}</span><strong id="cdTotal">0 €</strong></div><button class="btn btn-dark" id="checkoutBtn">${U.checkout}</button></div>
  </aside>
  <aside class="cart-drawer fav-drawer" id="favDrawer" aria-hidden="true">
    <div class="cd-head"><h3>${U.favorites}</h3><button id="fvClose" aria-label="${U.close}">×</button></div>
    <div class="cd-items" id="fvItems"></div>
  </aside><div class="scrim" id="scrim"></div>`;

  function ico(n) {
    const p = {
      search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>',
      heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.5-7 10-7 10z"/>',
      bag: '<path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8V6a3 3 0 016 0v2"/>'
    };
    return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.3">${p[n]}</svg>`;
  }

  document.body.insertAdjacentHTML("afterbegin", header);
  document.body.insertAdjacentHTML("beforeend", footer);
  if (CFG.announce) document.body.insertAdjacentHTML("afterbegin", `<div class="announce" role="note">${eh(CFG.announce)}</div>`);
  const nlGo = async () => {
    const i = $("#nl"), msg = $("#nlMsg"), v = i.value.trim();
    if (!/^\S+@\S+\.\S+$/.test(v)) { msg.textContent = EX.nlBad; return; }
    try {
      const r = await fetch("/api/forms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "newsletter", lang: LANG, fields: { email: v } }) });
      if (!r.ok) throw new Error("x");
      msg.textContent = EX.nlOk; i.value = "";
    } catch (e) { msg.textContent = EX.formFail; }
  };
  $("#nlBtn").onclick = nlGo;
  $("#nl").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); nlGo(); } });

  /* ---------- Смяна на език (линк към същата страница в другата папка) ---------- */
  const langBtn = $("#langBtn"), langMenu = $("#langMenu");
  function setLangMenu(open) {
    if (open) $$("[data-base]", langMenu).forEach(a => { a.href = a.dataset.base + location.search + location.hash; });
    langMenu.classList.toggle("open", open);
    langBtn.setAttribute("aria-expanded", String(open));
  }
  langBtn.onclick = e => { e.stopPropagation(); setLangMenu(!langMenu.classList.contains("open")); };
  langMenu.addEventListener("click", e => {
    const a = e.target.closest("[data-lang]");
    if (a) { try { localStorage.setItem("lang", a.dataset.lang); } catch (err) {} }
  });
  document.addEventListener("click", () => setLangMenu(false));

  /* ---------- Странично меню ---------- */
  const hdr = $("#header"), menu = $("#sideMenu"), root = $("#smRoot");
  function setMenu(open) {
    menu.classList.toggle("open", open);
    $("#scrim").classList.toggle("open", open);
    menu.setAttribute("aria-hidden", String(!open));
    $("#menuBtn").setAttribute("aria-expanded", String(open));
    if (!open) resetMenu();
  }
  function resetMenu() {
    root.classList.remove("shift");
    menu.querySelectorAll(".sub").forEach(p => p.classList.remove("active"));
  }
  $("#menuBtn").onclick = () => { setSearch(false); setFav(false); setMenu(true); };
  $("#smClose").onclick = () => setMenu(false);
  menu.addEventListener("click", e => {
    const t = e.target.closest("button,a"); if (!t) return;
    if (t.dataset.open) { root.classList.add("shift"); $("#sm-" + t.dataset.open).classList.add("active"); }
    else if (t.hasAttribute("data-back")) resetMenu();
    else if (t.hasAttribute("data-close")) setMenu(false);
    else if (t.tagName === "A") setMenu(false);
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") { setLangMenu(false); setMenu(false); toggleDrawer(false); setSearch(false); setFav(false); } });

  /* ---------- Търсене (падащ панел) ---------- */
  const spanel = $("#searchPanel"), sinput = $("#searchInput");
  const tile = p => `<div class="s-tile">${heartBtn(p.id)}<a class="s-main" href="${p.url}"><span class="ph${phc(p)}" style="--tone:${p.tone}${imgSt(p)}"></span><small>${eh(p.name)}</small><em>${eur(p.price)}</em></a></div>`;
  function renderSearch() {
    const q = sinput.value.trim().toLowerCase(), T = S.search;
    const hits = q ? ALL.filter(p => (p.name + " " + S.cats[p.c]).toLowerCase().includes(q)) : [];
    const list = (title, arr) => `<h4>${title}</h4><ul class="sp-list">${arr.map(t => `<li><button data-q="${eh(t)}">${eh(t)}</button></li>`).join("")}</ul>`;
    let left;
    if (!q) left = list(T.trendingTitle, T.trending) + list(T.collectionsTitle, T.collections);
    else if (hits.length) {
      const names = [...new Set(hits.map(p => p.name))].slice(0, 6);
      const cols = T.collections.filter(c => c.toLowerCase().includes(q));
      left = list(U.suggestions, names) + (cols.length ? list(T.collectionsTitle, cols) : "");
    } else left = `<h4>${U.noResults(eh(sinput.value.trim()))}</h4><p class="sp-note">${U.tryHint}</p>` + list(T.trendingTitle, T.trending);
    $("#spLeft").innerHTML = left;
    const show = hits.length ? hits.slice(0, 8) : ALL.filter(p => p.id <= 10).slice(0, 4);
    $("#spRightTitle").textContent = hits.length ? U.results + " (" + hits.length + ")" : T.suggestTitle;
    $("#spGrid").innerHTML = show.map(tile).join("");
    renderFavs();
  }
  function setSearch(open) {
    spanel.classList.toggle("open", open);
    $("#searchScrim").classList.toggle("open", open);
    spanel.setAttribute("aria-hidden", String(!open));
    $("#searchBtn").setAttribute("aria-expanded", String(open));
    if (open) { renderSearch(); setTimeout(() => sinput.focus(), 60); } else { sinput.value = ""; }
  }
  $("#searchBtn").onclick = () => setSearch(!spanel.classList.contains("open"));
  $("#searchClose").onclick = $("#searchScrim").onclick = () => setSearch(false);
  sinput.addEventListener("input", renderSearch);
  spanel.addEventListener("click", e => {
    const q = e.target.closest("[data-q]");
    if (q) { sinput.value = q.dataset.q; renderSearch(); sinput.focus(); }
  });

  addEventListener("scroll", () => hdr.classList.toggle("scrolled", scrollY > 40), { passive: true });
  $("#toTop").onclick = e => { e.preventDefault(); scrollTo({ top: 0, behavior: "smooth" }); };

  /* ---------- Количка (localStorage, по продукт и размер) ---------- */
  const load = () => { try { return JSON.parse(localStorage.getItem("cart")) || []; } catch (e) { return []; } };
  const save = c => { try { localStorage.setItem("cart", JSON.stringify(c)); } catch (e) {} };
  const keyOf = i => i.key || String(i.id);
  let cart = load();
  function renderCart() {
    const rows = cart.map(i => ({ i, p: byId(i.id) })).filter(r => r.p);
    $("#cartCount").textContent = rows.reduce((a, r) => a + r.i.qty, 0) || "";
    $("#cdItems").innerHTML = rows.length ? rows.map(({ i, p }) => `
      <div class="cd-item"><a href="${p.url}" class="ph${phc(p)}" style="--tone:${p.tone}${imgSt(p)}" aria-label="${eh(p.name)}"></a>
      <div><p><a href="${p.url}">${eh(p.name)}</a></p><small>${i.size ? U.sizeSuffix + " " + eh(i.size) + " · " : ""}${eur(p.price)} × ${i.qty}</small></div>
      <button data-rm="${eh(keyOf(i))}" aria-label="${U.remove}">×</button></div>`).join("") : `<p class='empty'>${U.cartEmpty}</p>`;
    $("#cdTotal").textContent = eur(rows.reduce((a, r) => a + r.p.price * r.i.qty, 0));
  }
  window.addToCart = (id, size) => {
    const p = byId(id); if (!p) return;
    const key = id + "|" + (size || "");
    const ex = cart.find(i => keyOf(i) === key);
    ex ? ex.qty++ : cart.push({ id: p.id, key, size: size || "", qty: 1 });
    save(cart); renderCart(); setFav(false); toggleDrawer(true);
  };
  function toggleDrawer(open) {
    $("#drawer").classList.toggle("open", open); $("#scrim").classList.toggle("open", open);
    $("#drawer").setAttribute("aria-hidden", String(!open));
  }
  $("#cartBtn").onclick = () => { setFav(false); setSearch(false); toggleDrawer(true); };
  $("#cdClose").onclick = () => toggleDrawer(false);
  $("#scrim").onclick = () => { toggleDrawer(false); setMenu(false); setFav(false); };
  $("#cdItems").addEventListener("click", e => {
    const k = e.target.dataset.rm; if (!k) return;
    cart = cart.filter(i => keyOf(i) !== k); save(cart); renderCart();
  });
  renderCart();

  /* ---------- Поръчка (checkout) ---------- */
  document.body.insertAdjacentHTML("beforeend", `
  <div class="modal" id="coModal" role="dialog" aria-modal="true" aria-hidden="true" aria-labelledby="coTitle"><div class="modal-box">
    <div class="modal-head"><h3 id="coTitle">${EX.coTitle}</h3><button type="button" id="coClose" aria-label="${U.close}">×</button></div>
    <div id="coBody"></div></div></div>`);
  const coModal = $("#coModal"), coBody = $("#coBody");
  const shipFor = sub => (!CFG.shipping.price || sub >= CFG.shipping.freeOver ? 0 : CFG.shipping.price);
  function setCo(open) { coModal.classList.toggle("open", open); coModal.setAttribute("aria-hidden", String(!open)); }
  function openCheckout() {
    const rows = cart.map(i => ({ i, p: byId(i.id) })).filter(r => r.p);
    if (!rows.length) return;
    if (!CFG.api) { coBody.innerHTML = `<p class="empty">${EX.noShop}</p><a class="btn btn-dark" href="contact.html">${U.contact}</a>`; setCo(true); return; }
    const sub = rows.reduce((a, r) => a + r.p.price * r.i.qty, 0), ship = shipFor(sub);
    coBody.innerHTML = `
      <ul class="co-lines">${rows.map(({ i, p }) => `<li><span>${eh(p.name)}${i.size ? " · " + eh(i.size) : ""} × ${i.qty}</span><b>${eur(p.price * i.qty)}</b></li>`).join("")}</ul>
      <div class="co-sum"><div><span>${EX.coSub}</span><b>${eur(sub)}</b></div><div><span>${EX.coShip}</span><b>${ship ? eur(ship) : EX.coFree}</b></div><div class="t"><span>${EX.coTotal}</span><b>${eur(sub + ship)}</b></div></div>
      <form id="coForm" class="demo-form co-form" novalidate>
        <label class="f"><span>${EX.coName}</span><input name="name" required autocomplete="name"></label>
        <label class="f"><span>${EX.coPhone}</span><input name="phone" type="tel" required autocomplete="tel"></label>
        <label class="f"><span>${EX.coEmail}</span><input name="email" type="email" required autocomplete="email"></label>
        <label class="f"><span>${EX.coCity}</span><input name="city" required autocomplete="address-level2"></label>
        <label class="f"><span>${EX.coAddr}</span><input name="address" required autocomplete="street-address"></label>
        <label class="f"><span>${EX.coNote}</span><textarea name="note" rows="2"></textarea></label>
        <fieldset class="co-pay"><legend>${EX.coPay}</legend>${CFG.pay.map((m, k) => `<label><input type="radio" name="payment" value="${m}"${k ? "" : " checked"}> ${m === "bank" ? EX.payBank : EX.payCod}</label>`).join("")}</fieldset>
        <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
        <p class="form-err" id="coErr" role="alert"></p>
        <button class="btn btn-dark" type="submit" id="coSend">${EX.coSend}</button>
      </form>`;
    setCo(true);
    $("#coForm").addEventListener("submit", async e => {
      e.preventDefault();
      const f = e.target, err = $("#coErr"), btn = $("#coSend");
      if (!f.checkValidity()) { err.textContent = EX.coReq; f.reportValidity(); return; }
      err.textContent = ""; btn.disabled = true; btn.textContent = EX.coSending;
      const fd = Object.fromEntries(new FormData(f));
      try {
        const r = await fetch("/api/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
          lang: LANG, website: fd.website, payment: fd.payment,
          customer: { name: fd.name, phone: fd.phone, email: fd.email, city: fd.city, address: fd.address, note: fd.note },
          items: cart.map(i => ({ id: i.id, size: i.size || "", qty: i.qty })) }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) { err.textContent = j.error === "stock" ? EX.coStock : EX.coErr; btn.disabled = false; btn.textContent = EX.coSend; return; }
        cart = []; save(cart); renderCart();
        coBody.innerHTML = `<div class="co-done"><h4>${EX.coThanks} ${eh(j.number)}</h4><p>${EX.coThanks2}</p>${j.bank ? `<div class="co-bank"><b>${EX.coBank}</b><p>${eh(j.bank).replace(/\n/g, "<br>")}</p></div>` : ""}<button class="btn btn-dark" id="coDone" type="button">${EX.coBack}</button></div>`;
        $("#coDone").onclick = () => setCo(false);
      } catch (x) { err.textContent = EX.coErr; btn.disabled = false; btn.textContent = EX.coSend; }
    });
  }
  $("#checkoutBtn").onclick = () => { toggleDrawer(false); openCheckout(); };
  $("#coClose").onclick = () => setCo(false);
  coModal.addEventListener("click", e => { if (e.target === coModal) setCo(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") setCo(false); });

  /* ---------- Любими (localStorage, без акаунт) ---------- */
  const loadF = () => { try { return JSON.parse(localStorage.getItem("fav")) || []; } catch (e) { return []; } };
  let favs = loadF();
  const isFav = id => favs.includes(id);
  function heartBtn(id, cls = "s-heart") {
    const on = isFav(id);
    return `<button class="${cls}${on ? " on" : ""}" data-fav="${id}" aria-label="${U.fav}" aria-pressed="${on}">${ico("heart")}</button>`;
  }
  function renderFavs() {
    try { localStorage.setItem("fav", JSON.stringify(favs)); } catch (e) {}
    $("#favCount").textContent = favs.length || "";
    $("#favBtn").classList.toggle("has", favs.length > 0);
    $("#fvItems").innerHTML = favs.length ? favs.map(byId).filter(Boolean).map(p => `
      <div class="cd-item"><a href="${p.url}" class="ph${phc(p)}" style="--tone:${p.tone}${imgSt(p)}" aria-label="${eh(p.name)}"></a>
      <div><p><a href="${p.url}">${eh(p.name)}</a></p><small>${priceHTML(p)}</small>${p.sz
        ? `<a class="fv-add" href="${p.url}">${U.selectSize}</a>`
        : `<button class="fv-add" data-add="${p.id}">${U.addToCart}</button>`}</div>
      <button data-fav="${p.id}" aria-label="${U.removeFav}">×</button></div>`).join("") : `<p class='empty'>${U.favEmpty}</p>`;
    $$("[data-fav].s-heart, [data-fav].pdp-fav").forEach(b => {
      const on = isFav(+b.dataset.fav); b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
      if (b.classList.contains("pdp-fav")) { b.querySelector("span").textContent = on ? U.favRemove : U.favAdd; }
    });
  }
  function setFav(open) {
    $("#favDrawer").classList.toggle("open", open);
    $("#scrim").classList.toggle("open", open || $("#drawer").classList.contains("open") || menu.classList.contains("open"));
    $("#favDrawer").setAttribute("aria-hidden", String(!open));
  }
  $("#favBtn").onclick = () => { toggleDrawer(false); setMenu(false); setSearch(false); setFav(!$("#favDrawer").classList.contains("open")); };
  $("#fvClose").onclick = () => setFav(false);
  document.addEventListener("click", e => {
    const f = e.target.closest("[data-fav]"); if (f) {
      e.preventDefault(); const id = +f.dataset.fav;
      favs = isFav(id) ? favs.filter(x => x !== id) : [...favs, id]; renderFavs(); return;
    }
    const a = e.target.closest("[data-add]"); if (a && !a.closest("form")) window.addToCart(+a.dataset.add);
  });
  renderFavs();

  const card = p => `
    <article class="p-card">${heartBtn(p.id)}<a href="${p.url}" class="p-img ph${phc(p)}" style="--tone:${p.tone}${imgSt(p)}" aria-label="${eh(p.name)}"></a>
    <div class="p-meta"><h3><a href="${p.url}">${eh(p.name)}</a></h3><span>${priceHTML(p)}</span></div>
    ${p.soldout ? `<span class="p-add soldout">${EX.soldOut}</span>` : p.sz ? `<a class="p-add" href="${p.url}">${U.selectSize}</a>` : `<button class="p-add" data-add="${p.id}">${U.addToCart}</button>`}</article>`;

  /* ---------- Начална страница ---------- */
  const hl = $("#highlights");
  if (hl) {
    const draw = k => { hl.querySelector(".hl-grid").innerHTML = S.highlights[k].map((h, i) => `<a href="${h[2]}" class="hl-tile ph" data-slot="hl_${k}_${i}" style="--tone:${h[1]}"><span>${h[0]}</span></a>`).join(""); applySlots(); };
    draw("women");
    hl.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => {
      hl.querySelectorAll("[data-tab]").forEach(x => x.classList.toggle("on", x === b)); draw(b.dataset.tab);
    });
  }
  const col = $("#collection");
  if (col) col.innerHTML = `<div class="col-hero ph" data-slot="colhero" style="--tone:#d6cfc6"></div>` + S.collection.map(byId).map(c => `
    <div class="col-card">${heartBtn(c.id)}<a href="${c.url}"><small>${U.tagNew || (LANG === "bg" ? "Ново" : "New")}</small><div class="ph${phc(c)}" style="--tone:${c.tone}${imgSt(c)}"></div>
    <p><span>${eh(c.name)}</span><span>${eur(c.price)}</span></p></a></div>`).join("");
  applySlots();
  const pause = $("#heroPause");
  if (pause) pause.onclick = () => pause.classList.toggle("paused");

  /* ---------- Каталог (Нови, Акцент, Жени, Мъже, Чанти, Подаръци) ---------- */
  const catRoot = $("#catalog");
  if (catRoot) {
    const sec = document.body.dataset.section;
    const q = new URLSearchParams(location.search);
    const fixedG = sec === "women" ? "w" : sec === "men" ? "m" : "";
    const genderTabs = ["new", "feat", "gifts"].includes(sec);
    let g = fixedG || q.get("g") || "", active = q.get("c") || "", max = +q.get("max") || 0;
    const secFilter = {
      women: p => p.g === "w", men: p => p.g === "m",
      bags: p => S.groups.bags.includes(p.c),
      new: p => p.tags.includes("new"), feat: p => p.tags.includes("feat"), gifts: p => p.tags.includes("gift")
    }[sec] || (() => true);
    const title = (S.nav.find(n => n.id === sec) || {}).label || "";
    const inCat = (p, c) => !c || p.c === c || (S.groups[c] || []).includes(p.c);
    const side = $("#sideNav"), grid = $("#productGrid");
    function sync() {
      const u = new URLSearchParams();
      if (!fixedG && g) u.set("g", g); if (active) u.set("c", active); if (max) u.set("max", max);
      try { history.replaceState(null, "", location.pathname + (u.toString() ? "?" + u : "")); } catch (e) {}
    }
    function render() {
      const base = ALL.filter(secFilter).filter(p => !g || p.g === g).filter(p => !max || p.price <= max);
      const present = S.catOrder.filter(c => base.some(p => p.c === c));
      const list = base.filter(p => inCat(p, active));
      const isGroup = !!S.groups[active];
      const btn = (c, label, on) => `<li><button data-c="${eh(c)}" class="${on ? "on" : ""}">${eh(label)}</button></li>`;
      side.innerHTML = `<h2>${title}</h2>
        ${genderTabs ? `<div class="g-tabs">${[["", U.genderAll], ["w", U.genderW], ["m", U.genderM]].map(t => `<button data-g="${t[0]}" class="${g === t[0] ? "on" : ""}">${t[1]}</button>`).join("")}</div>` : ""}
        <ul>${btn("", U.viewAll, !active)}${isGroup ? btn(active, S.groupLabels[active], true) : ""}${present.map(c => btn(c, S.cats[c], active === c)).join("")}
        ${max ? `<li><button data-max="0" class="on">${U.under(max)} ×</button></li>` : ""}</ul>
        <p class="cat-count">${U.items(list.length)}</p>`;
      grid.innerHTML = list.map(card).join("") || `<p class='empty'>${U.noProducts}</p>`;
      renderFavs(); sync();
    }
    side.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      if ("c" in b.dataset) active = b.dataset.c;
      else if ("g" in b.dataset) { g = b.dataset.g; active = ""; }
      else if ("max" in b.dataset) max = 0;
      render();
    });
    render();
  }

  /* ---------- Продуктова страница ---------- */
  const pdp = $("#pdp");
  if (pdp) {
    const p = byId(document.body.dataset.pid);
    if (!p) {
      pdp.innerHTML = `<p class="empty">${U.notFound} <a href="index.html" class="link-sm">${U.backToShop}</a></p>`;
    } else {
      const gr = groupOf(p.c), sizes = sizeList(p);
      const secPage = p.g === "m" ? "men.html" : "women.html";
      const pct = p.old ? Math.round((p.old - p.price) / p.old * 100) : 0;
      const sku = "PG" + String(p.id).padStart(4, "0");
      let size = "";
      const related = ALL.filter(x => x.id !== p.id && x.c === p.c).concat(ALL.filter(x => x.id !== p.id && x.c !== p.c && groupOf(x.c) === gr && x.g === p.g)).slice(0, 4);
      pdp.innerHTML = `
        <div class="pdp-gallery">
          ${gallery(p)}
        </div>
        <div class="pdp-info">
          <p class="pdp-line"><a href="${secPage}?c=${p.c}">${S.cats[p.c]}</a> · ${S.brand} ${U.lines[p.line]}</p>
          <h1 class="pdp-title">${eh(p.name)}</h1>
          <p class="pdp-price">${priceHTML(p)}</p>
          ${p.old ? `<p class="pdp-save">${U.save(pct)}</p>` : ""}
          <p class="pdp-tax">${U.taxIncluded} <a href="delivery.html">${U.shipping}</a> ${U.calcAtCheckout}</p>
          <p class="pdp-label">${U.color}:</p><p class="pdp-val"><span>${eh(p.color)}</span></p>
          ${sizes.length ? `<p class="pdp-label">${U.size}: <a href="size-guide.html" class="pdp-guide">${U.sizeGuide}</a></p>
            <div class="pdp-sizes" id="pdpSizes" role="radiogroup" aria-label="${U.size}">${sizes.map((s, i) => sizeOk(p, i)
              ? `<button type="button" role="radio" aria-checked="false" data-size="${eh(s)}">${eh(s)}</button>`
              : `<button type="button" class="out" disabled aria-label="${eh(s)}">${eh(s)}</button>`).join("")}</div>` : `<p class="pdp-label">${U.size}:</p><p class="pdp-val"><span>${U.oneSize}</span></p>`}
          <p class="pdp-label">${U.style}:</p><p class="pdp-val"><span>${sku}</span></p>
          <p class="pdp-msg" id="pdpMsg" role="status" aria-live="polite"></p>
          <div class="pdp-actions">
            <button class="pdp-add" id="pdpAdd"${p.soldout ? " disabled" : ""}>${p.soldout ? EX.soldOut : U.addToCart}</button>
            <button class="pdp-fav" data-fav="${p.id}" aria-pressed="false"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M12 20s-7-4.5-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.5-7 10-7 10z"/></svg><span>${U.favAdd}</span></button>
          </div>
          <div class="pdp-acc">
            <details open><summary>${U.details}</summary><p>${U.detailText[gr]}</p></details>
            <details><summary>${U.sizeFit}</summary><p>${sizes.length ? U.fitText : U.oneSizeText}</p></details>
            <details><summary>${U.deliveryReturns}</summary><p>${U.deliveryHtml}</p></details>
          </div>
        </div>
        ${related.length ? `<section class="pdp-related"><h2>${U.related}</h2><div class="rel-grid">${related.map(card).join("")}</div></section>` : ""}`;
      const msg = $("#pdpMsg");
      const sz = $("#pdpSizes");
      if (sz) sz.addEventListener("click", e => {
        const b = e.target.closest("button[data-size]"); if (!b) return;
        size = b.dataset.size; msg.textContent = "";
        $$("button[data-size]", sz).forEach(x => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-checked", String(on)); });
      });
      $("#pdpAdd").onclick = () => {
        if (sizes.length && !size) { msg.textContent = U.pickSize; return; }
        msg.textContent = ""; window.addToCart(p.id, size);
      };
      renderFavs();
    }
  }

  /* ---------- Съдържателни страници: демо форми, бисквитки, акаунт ---------- */
  const PAGE_SLUG = (location.pathname.split("/").pop() || "index").replace(/\.html$/, "");
  $$("form[data-demo]").forEach(f => f.addEventListener("submit", async e => {
    e.preventDefault();
    if (!f.checkValidity()) { f.reportValidity(); return; }
    const m = document.createElement("p"); m.className = "form-ok"; m.setAttribute("role", "status");
    if (PAGE_SLUG === "account") { m.textContent = EX.acc; f.replaceWith(m); return; }
    const btn = f.querySelector("[type=submit]"); if (btn) btn.disabled = true;
    let er = f.querySelector(".form-err");
    if (!er) { er = document.createElement("p"); er.className = "form-err"; er.setAttribute("role", "alert"); f.appendChild(er); }
    er.textContent = "";
    try {
      const fd = Object.fromEntries(new FormData(f));
      const r = await fetch("/api/forms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: PAGE_SLUG, lang: LANG, fields: fd }) });
      if (!r.ok) throw new Error("x");
      m.textContent = U.formThanks; f.replaceWith(m);
    } catch (x) { er.textContent = EX.formFail; if (btn) btn.disabled = false; }
  }));
  const ck = $("#cookieForm");
  if (ck) {
    let st = {}; try { st = JSON.parse(localStorage.getItem("cookies")) || {}; } catch (e) {}
    $$("input[data-ck]", ck).forEach(i => { i.checked = !!st[i.dataset.ck]; });
    ck.addEventListener("submit", e => {
      e.preventDefault();
      const o = {}; $$("input[data-ck]", ck).forEach(i => { o[i.dataset.ck] = i.checked; });
      try { localStorage.setItem("cookies", JSON.stringify(o)); } catch (err) {}
      $("#ckMsg").textContent = U.cookiesSaved;
    });
  }
  $$(".acc-tabs").forEach(t => t.addEventListener("click", e => {
    const b = e.target.closest("button[data-pane]"); if (!b) return;
    $$("button[data-pane]", t).forEach(x => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-selected", String(on)); });
    $$(".acc-pane").forEach(p => { p.hidden = p.id !== b.dataset.pane; });
  }));

  /* ---------- Чат асистент (поле като в Claude, демо логика без сървър) ---------- */
  const CH = U.chat;
  document.body.insertAdjacentHTML("beforeend", `
  <button class="chat-fab" id="chatFab" aria-label="${CH.open}" aria-expanded="false" aria-controls="chatPanel">
    <span class="chat-ico"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 5h16v11H9l-5 4V5z"/></svg></span><span class="chat-fab-label">${CH.label}</span></button>
  <section class="chat" id="chatPanel" role="dialog" aria-label="${CH.title}" aria-hidden="true">
    <div class="chat-head"><span>${CH.title}</span><button id="chatClose" aria-label="${CH.close}">×</button></div>
    <div class="chat-log" id="chatLog" aria-live="polite"></div>
    <div class="chat-chips" id="chatChips" hidden>${CH.chips.map(c => `<button type="button">${c}</button>`).join("")}</div>
    <form class="chat-box" id="chatForm">
      <textarea id="chatInput" rows="2" placeholder="${CH.placeholder}" aria-label="${CH.placeholder}"></textarea>
      <div class="chat-row">
        <button type="button" class="cb-plus" id="chatPlus" aria-label="${CH.attach}" aria-expanded="false">+</button>
        <span class="cb-right">
          <button type="button" class="cb-mic" id="chatMic" aria-label="${CH.voice}" hidden><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg></button>
          <button type="submit" class="cb-send" aria-label="${CH.send}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M20 5v8a2 2 0 01-2 2H5m0 0l4-4m-4 4l4 4"/></svg></button>
        </span>
      </div>
    </form>
    <p class="chat-note">${CH.disclaimer}</p>
  </section>`);
  const chat = $("#chatPanel"), log = $("#chatLog"), cin = $("#chatInput"), chips = $("#chatChips");
  let greeted = false;
  function setChat(open) {
    chat.classList.toggle("open", open);
    chat.setAttribute("aria-hidden", String(!open));
    $("#chatFab").setAttribute("aria-expanded", String(open));
    if (open) {
      unread = 0; badge();
      if (!greeted) { greeted = true; say(CH.hello, "bot"); }
      setTimeout(() => cin.focus(), 80);
    }
  }
  function say(text, who, extra) {
    const m = document.createElement("div"); m.className = "msg " + who;
    m.appendChild(document.createTextNode(text));
    (extra || []).forEach(l => { const a = document.createElement("a"); a.href = l[0]; a.textContent = l[1]; m.appendChild(a); });
    log.appendChild(m); log.scrollTop = log.scrollHeight; return m;
  }
  function localReply(text) {
    const t = " " + text.toLowerCase().trim() + " ";
    const bare = text.toLowerCase().trim().replace(/[!?.,]+$/g, "");
    for (const e of CH.kb) {
      if (e.exact ? e.k.includes(bare) : e.k.some(k => t.includes(k.length < 4 ? " " + k.trim() + " " : k))) {
        return { a: e.a, l: e.l ? [e.l] : [] };
      }
    }
    const toks = t.split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2 && !CH.stop.includes(w));
    const scored = ALL.map(p => {
      const hay = (p.name + " " + S.cats[p.c] + " " + p.color).toLowerCase();
      return { p, s: toks.filter(w => hay.includes(w.length > 4 ? w.slice(0, -1) : w)).length };
    }).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3);
    if (scored.length) return { a: CH.found, l: scored.map(x => [x.p.url, x.p.name + ", " + eur(x.p.price)]) };
    return { a: CH.noMatch, l: [["contact.html", CH.contact]] };
  }
  async function askLocal(text) {
    say(text, "me");
    const typing = say(CH.typing + "…", "bot typing");
    let r = null;
    if (window.PELAGIA_CHAT_URL) { /* по желание: Cloudflare Worker, връща { reply } */
      try {
        const res = await fetch(window.PELAGIA_CHAT_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: text, lang: LANG }) });
        const j = await res.json(); if (j && j.reply) r = { a: j.reply, l: [] };
      } catch (e) {}
    }
    if (!r) { await new Promise(ok => setTimeout(ok, 450)); r = localReply(text); }
    typing.remove(); say(r.a, "bot", r.l);
  }

  /* ---------- Чат със служителите (сървър) ---------- */
  let chatId = ""; try { chatId = localStorage.getItem("chatId") || ""; } catch (e) {}
  let lastId = 0, unread = 0, online = false, staffActive = false, restoring = false;
  const seen = new Set();
  const api = (path, body) => fetch(path, { method: body ? "POST" : "GET", headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined }).then(r => r.json());
  function badge() { const f = $("#chatFab"); f.classList.toggle("unread", unread > 0); f.dataset.n = unread || ""; }
  function addMsg(m) {
    if (seen.has(m.id)) return;
    seen.add(m.id); lastId = Math.max(lastId, m.id);
    if (m.role === "staff") {
      say(m.text, "bot staff");
      if (!restoring && !chat.classList.contains("open")) { unread++; badge(); }
    } else if (restoring) say(m.text, m.role === "visitor" ? "me" : "bot");
  }
  async function poll() {
    if (!chatId || document.hidden) return;
    try {
      const j = await api("/api/chat/poll?chatId=" + encodeURIComponent(chatId) + "&after=" + lastId);
      if (!j.ok) { if (j.error === "nochat") { chatId = ""; try { localStorage.removeItem("chatId"); } catch (e) {} } return; }
      online = !!j.online; staffActive = !!j.staffActive;
      j.msgs.forEach(addMsg);
    } catch (e) {}
  }
  async function ask(text) {
    if (!CFG.api) return askLocal(text);
    say(text, "me");
    let j;
    try {
      j = await api("/api/chat/message", { chatId, text, lang: LANG, page: location.pathname });
      if (!j.ok) throw new Error(j.error || "x");
    } catch (e) { say(EX.formFail, "bot"); return; }
    chatId = j.chatId; try { localStorage.setItem("chatId", chatId); } catch (e) {}
    seen.add(j.id); lastId = Math.max(lastId, j.id); online = !!j.online; staffActive = !!j.staffActive;
    if (staffActive) return;
    const typing = say(CH.typing + "…", "bot typing");
    await new Promise(ok => setTimeout(ok, 450));
    let r = CFG.bot ? localReply(text) : null;
    if (!r || r.a === CH.noMatch) r = { a: online ? EX.staffNote : EX.offNote, l: [["contact.html", CH.contact]] };
    typing.remove(); say(r.a, "bot", r.l);
    api("/api/chat/bot", { chatId, text: r.a }).then(x => { if (x && x.id) { seen.add(x.id); lastId = Math.max(lastId, x.id); } }).catch(() => {});
  }
  if (chatId) {
    restoring = true;
    poll().then(() => { restoring = false; if (log.children.length) greeted = true; });
  }
  if (CFG.api) {
    const tick = () => poll().finally(() => setTimeout(tick, chat.classList.contains("open") ? 3500 : 12000));
    setTimeout(tick, 4000);
  }
  $("#chatFab").onclick = () => setChat(!chat.classList.contains("open"));
  $("#chatClose").onclick = () => setChat(false);
  $("#chatPlus").onclick = () => {
    chips.hidden = !chips.hidden; $("#chatPlus").setAttribute("aria-expanded", String(!chips.hidden));
  };
  chips.addEventListener("click", e => { const b = e.target.closest("button"); if (b) { chips.hidden = true; ask(b.textContent); } });
  $("#chatForm").addEventListener("submit", e => {
    e.preventDefault(); const v = cin.value.trim(); if (!v) return;
    cin.value = ""; cin.style.height = ""; chips.hidden = true; ask(v);
  });
  cin.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("#chatForm").requestSubmit(); } });
  cin.addEventListener("input", () => { cin.style.height = "auto"; cin.style.height = Math.min(cin.scrollHeight, 110) + "px"; });
  document.addEventListener("keydown", e => { if (e.key === "Escape") setChat(false); });
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) {
    const mic = $("#chatMic"); mic.hidden = false;
    mic.onclick = () => {
      const r = new SR(); r.lang = LANG === "bg" ? "bg-BG" : "en-US"; r.interimResults = false;
      mic.classList.add("rec");
      r.onresult = ev => { cin.value = (cin.value + " " + ev.results[0][0].transcript).trim(); cin.dispatchEvent(new Event("input")); };
      r.onend = () => mic.classList.remove("rec");
      try { r.start(); } catch (e) { mic.classList.remove("rec"); }
    };
  }
})();

document.addEventListener('click', function (e) {
  if (!e.target.closest('#heroPause')) return;
  var v = document.querySelector('.hero-video');
  if (v) { v.paused ? v.play() : v.pause(); }
});
