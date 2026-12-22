// Смяна на адреса на сайта във всички страници (canonical, hreflang, sitemap, robots, Open Graph).
// Употреба:  npm run domain -- https://www.вашдомейн.bg
import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join, extname } from "node:path";

const target = (process.argv[2] || "").replace(/\/+$/, "");
if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i.test(target)) {
  console.error("Въведете пълен адрес, напр.:  npm run domain -- https://www.pelagia.bg");
  process.exit(1);
}
const host = new URL(target).hostname.replace(/^www\./, "");
let files = 0;
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { walk(p); continue; }
    if (![".html", ".xml", ".txt", ".webmanifest", ".js"].includes(extname(p))) continue;
    const s = readFileSync(p, "utf8");
    const n = s.replaceAll("https://pelagia.example", target).replaceAll("@pelagia.example", "@" + host);
    if (n !== s) { writeFileSync(p, n); files++; }
  }
})("public");
console.log(`Готово: ${files} файла обновени. Адрес: ${target}, имейл адреси: @${host}`);
