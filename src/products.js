// Продукти: превръщане на редовете от базата в JSON за сайта и за админ панела.
import { META } from "./meta.js";

const parse = (s, f) => { try { return JSON.parse(s); } catch { return f; } };
export const sizeList = (p) => (p.sz ? META.sizes[p.sz] || [] : [""]);

// stock: null = наличността не се следи; иначе {"размер": брой}
export function availability(p) {
  const stock = p.stock ? parse(p.stock, null) : null;
  if (!stock) return { avail: null, soldout: false, stock: null };
  const avail = {}; let any = false;
  for (const sz of sizeList(p)) { const ok = Number(stock[sz] || 0) > 0; avail[sz] = ok; if (ok) any = true; }
  return { avail, soldout: !any, stock };
}

export function publicProduct(p, lang) {
  const a = availability(p);
  const name = (lang === "bg" ? p.name_bg || p.name_en : p.name_en || p.name_bg) || "";
  const color = (lang === "bg" ? p.color_bg || p.color_en : p.color_en || p.color_bg) || "";
  const desc = (lang === "bg" ? p.desc_bg || p.desc_en : p.desc_en || p.desc_bg) || "";
  const tags = parse(p.tags, []).filter((t) => t !== "home");
  return {
    id: p.id, g: p.g, c: p.c, line: p.line, tone: p.tone, sz: p.sz, price: p.price, old: p.old || 0,
    tags, name, color, desc, url: `product-${p.id}-${p.slug}.html`, img: parse(p.images, []),
    soldout: a.soldout, avail: a.avail,
  };
}

export function adminProduct(p) {
  const a = availability(p);
  return {
    id: p.id, slug: p.slug, g: p.g, c: p.c, line: p.line, tone: p.tone, sz: p.sz, price: p.price, old: p.old || 0,
    tags: parse(p.tags, []), name_en: p.name_en, name_bg: p.name_bg, color_en: p.color_en, color_bg: p.color_bg,
    desc_en: p.desc_en, desc_bg: p.desc_bg, images: parse(p.images, []), stock: a.stock, hidden: !!p.hidden, sort: p.sort,
    soldout: a.soldout, updated_at: p.updated_at,
  };
}
