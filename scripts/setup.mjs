// Автоматична настройка на PELAGIA в Cloudflare. Пуска се с:  npm run setup
// Прави: вход в Cloudflare, база данни, хранилище за снимки, таблици и продукти, таен ключ, публикуване.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import readline from "node:readline/promises";

const say = (m) => console.log("\n\x1b[33m▶ " + m + "\x1b[0m");
const ok = (m) => console.log("\x1b[32m✔ " + m + "\x1b[0m");
const bad = (m) => console.log("\x1b[31m✘ " + m + "\x1b[0m");
const wr = (args, o = {}) => spawnSync("npx", ["wrangler", ...args], { shell: true, encoding: "utf8", stdio: o.capture ? ["pipe", "pipe", "pipe"] : o.input ? ["pipe", "inherit", "inherit"] : "inherit", input: o.input });
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = async (q) => (await rl.question(q)).trim();

if (!existsSync("wrangler.toml")) { bad("Пуснете командата в папката, където е wrangler.toml."); process.exit(1); }

say("1/7 Вход в Cloudflare (ще се отвори браузър, натиснете Allow)");
const who = wr(["whoami"], { capture: true });
if (!/You are logged in|associated with the email/i.test((who.stdout || "") + (who.stderr || ""))) {
  if (wr(["login"]).status !== 0) { bad("Входът не успя."); process.exit(1); }
}
ok("Влязохте в Cloudflare");

say("2/7 База данни");
wr(["d1", "create", "pelagia"], { capture: true }); // ако вече я има, просто продължаваме
const list = wr(["d1", "list", "--json"], { capture: true });
let id = "";
try { id = JSON.parse(list.stdout).find((d) => d.name === "pelagia")?.uuid || ""; } catch {}
if (!id) { bad("Не успях да намеря базата. Изпълнете ръчно: npx wrangler d1 create pelagia"); process.exit(1); }
let toml = readFileSync("wrangler.toml", "utf8");
toml = toml.replace(/database_id\s*=\s*"[^"]*"/, `database_id = "${id}"`);
writeFileSync("wrangler.toml", toml);
ok("Базата е готова и е записана в wrangler.toml");

say("3/7 Хранилище за снимки (R2)");
const r2 = wr(["r2", "bucket", "create", "pelagia-images"], { capture: true });
const r2out = (r2.stdout || "") + (r2.stderr || "");
if (r2.status !== 0 && !/already exists/i.test(r2out)) {
  bad("R2 не е включено. В Cloudflare влезте в R2 → Purchase R2 plan (изисква карта, безплатната квота е голяма), после пуснете 'npm run setup' отново.");
  console.log(r2out.slice(0, 400)); process.exit(1);
}
ok("Хранилището за снимки е готово");

say("4/7 Таблици и 49-те начални продукта");
for (const f of ["schema.sql", "seed.sql"]) if (wr(["d1", "execute", "pelagia", "--remote", `--file=${f}`, "-y"]).status !== 0) { bad("Грешка при " + f); process.exit(1); }
ok("Базата е пълна");

say("5/7 Домейн (по желание)");
const dom = await ask("Въведете домейна с https:// (напр. https://www.pelagia.bg) или Enter, за да го направите по-късно: ");
if (dom) { if (spawnSync("node", ["scripts/set-domain.mjs", dom], { stdio: "inherit" }).status === 0) ok("Адресите са сменени"); }
rl.close();

say("6/7 Публикуване");
const dep = wr(["deploy"], { capture: true });
process.stdout.write((dep.stdout || "") + (dep.stderr || ""));
if (dep.status !== 0) { bad("Публикуването не успя. Прегледайте текста по-горе."); process.exit(1); }
const url = ((dep.stdout || "") + (dep.stderr || "")).match(/https:\/\/[^\s]+\.workers\.dev/)?.[0] || "";
ok("Сайтът е публикуван " + url);

say("7/7 Таен ключ за първия вход в админ панела");
const key = randomBytes(12).toString("hex");
const sec = wr(["secret", "put", "SETUP_KEY"], { input: key + "\n" });
if (sec.status !== 0) { bad("Не успях да задам ключа. Изпълнете: npx wrangler secret put SETUP_KEY"); process.exit(1); }
writeFileSync("SETUP-KEY.txt", `Ключ за първия вход в админ панела: ${key}\n`);
ok("Ключът е зададен");

console.log(`
\x1b[32m══════════════ ГОТОВО ══════════════\x1b[0m
Сайт:        ${url || "(вижте адреса по-горе)"}
Админ панел: ${url ? url + "/admin/" : "/admin/"}
Ключ за първия вход: \x1b[33m${key}\x1b[0m   (записан и във файла SETUP-KEY.txt)

Следва: отворете админ панела, въведете ключа, името си, потребителско име и парола.
За собствен домейн: Cloudflare → Workers & Pages → pelagia → Settings → Domains & Routes.
Не забравяйте да запазите промените в GitHub (Commit + Sync). Файлът SETUP-KEY.txt не се качва.
`);
