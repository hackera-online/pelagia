// SEO в реално време: продуктови страници, редактирани текстови страници и динамична sitemap.xml
import { META } from "./meta.js";
import { publicProduct } from "./products.js";
import { esc } from "./util.js";

const LOCALE = { en: "en_US", bg: "bg_BG" };
const ldJson = (o) => JSON.stringify(o).replace(/</g, "\\u003c");

export async function notFound(env, request) {
  const r = await env.ASSETS.fetch(new Request(new URL("/404.html", request.url)));
  return new Response(r.body, { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export async function productPage(env, request, url, lang, id, file) {
  const p = await env.DB.prepare("SELECT * FROM products WHERE id=?").bind(id).first();
  if (!p || p.hidden) return notFound(env, request);
  const expected = `product-${p.id}-${p.slug}.html`;
  if (file !== expected) return Response.redirect(`${url.origin}/${lang}/${expected}`, 301);
  const shell = await env.ASSETS.fetch(new Request(`${url.origin}/${lang}/product.html`));
  if (!shell.ok) return notFound(env, request);

  const pub = publicProduct(p, lang);
  const cat = META.cats[p.c]?.[lang] || "";
  const title = `${pub.name} | PELAGIA`;
  const fallbackDesc = lang === "bg" ? `${pub.name} от PELAGIA. ${cat}, ${pub.color}. €${pub.price}.` : `${pub.name} by PELAGIA. ${cat}, ${pub.color}. €${pub.price}.`;
  const desc = (pub.desc || fallbackDesc).replace(/\s+/g, " ").slice(0, 300);
  const other = lang === "bg" ? "en" : "bg";
  const urlSelf = `${url.origin}/${lang}/${expected}`;
  const imgs = pub.img.map((u) => url.origin + u);
  const section = p.g === "m" ? "men.html" : "women.html";
  const sectionLabel = (p.g === "m" ? { en: "Men", bg: "Мъже" } : { en: "Women", bg: "Жени" })[lang];
  const ld = [
    {
      "@context": "https://schema.org", "@type": "Product", name: pub.name, sku: `PG${String(p.id).padStart(4, "0")}`, description: desc,
      color: pub.color, brand: { "@type": "Brand", name: "PELAGIA" }, ...(imgs.length ? { image: imgs } : {}),
      offers: { "@type": "Offer", url: urlSelf, priceCurrency: "EUR", price: String(p.price), itemCondition: "https://schema.org/NewCondition",
                availability: pub.soldout ? "https://schema.org/OutOfStock" : "https://schema.org/InStock" },
    },
    {
      "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "PELAGIA", item: `${url.origin}/${lang}/index.html` },
        { "@type": "ListItem", position: 2, name: sectionLabel, item: `${url.origin}/${lang}/${section}` },
        { "@type": "ListItem", position: 3, name: pub.name, item: urlSelf },
      ],
    },
  ].map((o) => `<script type="application/ld+json">${ldJson(o)}</script>`).join("");
  const body = `<div class="pdp-info"><h1 class="pdp-title">${esc(pub.name)}</h1><p class="pdp-price">€${pub.price}</p><p>${esc(cat)}, ${esc(pub.color)}</p>${pub.desc ? `<p>${esc(pub.desc)}</p>` : ""}${pub.img.map((u) => `<img src="${esc(u)}" alt="${esc(pub.name)}" width="600">`).join("")}</div>`;
  const ogImage = imgs[0] || `${url.origin}/assets/img/og-default.png`;
  const setContent = (v) => ({ element(e) { e.setAttribute("content", v); } });

  const rw = new HTMLRewriter()
    .on("title", { element(e) { e.setInnerContent(title); } })
    .on('meta[name="description"]', setContent(desc))
    .on('meta[name="robots"]', setContent("index, follow, max-image-preview:large"))
    .on('link[rel="canonical"]', { element(e) { e.setAttribute("href", urlSelf); } })
    .on('link[hreflang="en"]', { element(e) { e.setAttribute("href", `${url.origin}/en/${expected}`); } })
    .on('link[hreflang="bg"]', { element(e) { e.setAttribute("href", `${url.origin}/bg/${expected}`); } })
    .on('meta[property="og:title"]', setContent(title)).on('meta[name="twitter:title"]', setContent(title))
    .on('meta[property="og:description"]', setContent(desc)).on('meta[name="twitter:description"]', setContent(desc))
    .on('meta[property="og:url"]', setContent(urlSelf)).on('meta[property="og:image"]', setContent(ogImage))
    .on('meta[property="og:locale"]', setContent(LOCALE[lang]))
    .on("body", { element(e) { e.setAttribute("data-pid", String(p.id)); e.setAttribute("data-alt", `../${other}/${expected}`); } })
    .on("script#ld", { element(e) { e.replace(ld, { html: true }); } })
    .on("#pdp", { element(e) { e.setInnerContent(body, { html: true }); } });
  const res = rw.transform(shell);
  return new Response(res.body, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60" } });
}

// Текстови страници, редактирани от админ панела
export async function pageOverride(env, request, url, lang, slug) {
  if (!META.textPages.includes(slug)) return null;
  const row = await env.DB.prepare("SELECT title,description,html FROM pages WHERE lang=? AND slug=?").bind(lang, slug).first();
  if (!row) return null;
  const asset = await env.ASSETS.fetch(new Request(url.toString()));
  if (!asset.ok) return asset;
  let rw = new HTMLRewriter().on(".page-inner", { element(e) { e.setInnerContent(row.html, { html: true }); } });
  if (row.title) {
    const t = row.title.includes("PELAGIA") ? row.title : `${row.title} | PELAGIA`;
    rw = rw.on("title", { element(e) { e.setInnerContent(t); } }).on('meta[property="og:title"]', { element(e) { e.setAttribute("content", t); } }).on('meta[name="twitter:title"]', { element(e) { e.setAttribute("content", t); } });
  }
  if (row.description) {
    rw = rw.on('meta[name="description"]', { element(e) { e.setAttribute("content", row.description); } })
      .on('meta[property="og:description"]', { element(e) { e.setAttribute("content", row.description); } })
      .on('meta[name="twitter:description"]', { element(e) { e.setAttribute("content", row.description); } });
  }
  const res = rw.transform(asset);
  return new Response(res.body, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60" } });
}

export async function sitemap(env, url) {
  const o = url.origin;
  const alt = (f) => `<xhtml:link rel="alternate" hreflang="en" href="${o}/en/${f}"/><xhtml:link rel="alternate" hreflang="bg" href="${o}/bg/${f}"/><xhtml:link rel="alternate" hreflang="x-default" href="${o}/"/>`;
  const entry = (f, lm) => ["en", "bg"].map((l) => `<url><loc>${o}/${l}/${f}</loc>${lm ? `<lastmod>${lm}</lastmod>` : ""}${alt(f)}</url>`).join("");
  const { results } = await env.DB.prepare("SELECT id,slug,updated_at FROM products WHERE hidden=0 ORDER BY id").all();
  const edited = await env.DB.prepare("SELECT slug, MAX(updated_at) u FROM pages GROUP BY slug").all();
  const em = new Map(edited.results.map((r) => [r.slug + ".html", r.u]));
  const day = (t) => (t ? new Date(t * 1000).toISOString().slice(0, 10) : "");
  const xml = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    `<url><loc>${o}/</loc></url>`,
    ...META.staticPages.map((f) => entry(f, day(em.get(f)))),
    ...results.map((p) => entry(`product-${p.id}-${p.slug}.html`, day(p.updated_at))), "</urlset>"].join("\n");
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=900" } });
}
