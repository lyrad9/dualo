// Images de partage (Open Graph) : une par page et par langue, dans public/og.
// Lancer : node scripts/og.mjs <dossier où Playwright est installé> [id…]
import { createRequire } from "node:module";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { PAGES } from "../src/content/pages.ts";
import { compare, compareOne } from "../src/content/compare.ts";

const [dir, ...only] = process.argv.slice(2);
const { chromium } = createRequire(pathToFileURL(join(resolve(dir), "x.js")))("playwright");
const pub = pathToFileURL(resolve(import.meta.dirname, "../public")).href;
const url = (p) => `${pub}/${p}`;

const laptop = (shot, s = "") => `<div class="lap" style="${s}"><i><img src="${url(`screens/${shot}.webp`)}"></i><img src="${url("devices/macbook.webp")}"></div>`;
const phone = (shot, s = "") => `<div class="tel" style="${s}"><i><img src="${url(`screens/${shot}.webp`)}"></i><img src="${url("devices/iphone.webp")}"></div>`;
const tv = (shot, s = "") => `<div class="tv" style="${s}"><img src="${url(`screens/${shot}.webp`)}"></div>`;
const duo = (pc, tel) => laptop(pc, "left:500px;top:112px;width:820px") + phone(tel, "left:480px;top:236px;width:186px");

/* id → fond, texte clair ou non, appareils, titres fr et en */
const L = {
  home: ["hero", 0, duo("mac-home", "p-home"), "Tous tes appareils enfin connectés", "All your devices finally connected"],
  pilot: ["pilot", 1, duo("mac-photos", "p-remote")],
  files: ["files", 0, duo("mac-photos", "p-photos")],
  remote: ["glow", 1, phone("p-actions", "left:640px;top:84px;width:250px") + phone("p-player", "left:900px;top:150px;width:250px")],
  screen: ["hero", 0, tv("tv-join", "left:560px;top:130px;width:720px")],
  mirror: ["screen", 1, laptop("mac-mirror-iphone", "left:500px;top:112px;width:820px") + phone("tel-iphone", "left:480px;top:236px;width:186px")],
  webcam: ["webcam", 0, phone("p-camera", "left:760px;top:42px;width:267px")],
  away: ["pilot", 1, duo("mac-home", "p-home")],
  compare: ["files", 0, duo("mac-home", "p-share"), compare.fr.title, compare.en.title],
  whatsapp: ["files", 0, duo("mac-photos", "p-gallery"), compareOne.fr.whatsapp.title, compareOne.en.whatsapp.title],
  localsend: ["webcam", 0, duo("mac-home", "p-photos"), compareOne.fr.localsend.title, compareOne.en.localsend.title],
  download: ["hero", 0, laptop("mac-home", "left:520px;top:120px;width:820px"), "Télécharge Dualo pour Windows", "Download Dualo for Windows"],
  web: ["files", 0, phone("p-share", "left:640px;top:84px;width:250px") + phone("p-gallery", "left:900px;top:150px;width:250px"), "Dualo web, sans rien installer", "Dualo web, nothing to install"],
};

const html = (bg, dark, art, title) => `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;position:relative;background:url(${url(`bg/${bg}.webp`)}) center/cover;color:${dark ? "#fff" : "#0b1020"};font-family:"Segoe UI Variable Display","Segoe UI",system-ui,sans-serif}
.veil{position:absolute;inset:0;background:linear-gradient(90deg,${dark ? "rgb(11 16 32/.6)" : "rgb(246 247 251/.88)"} 24%,transparent 62%)}
.txt{position:absolute;left:64px;top:60px;width:400px;height:510px;display:flex;flex-direction:column;justify-content:space-between}
.logo{display:flex;align-items:center;gap:14px;font-size:38px;font-weight:700;letter-spacing:-.03em}.logo img{width:50px;height:50px}
h1{font-size:58px;line-height:1.04;font-weight:700;letter-spacing:-.035em;text-wrap:balance}
.url{font-size:24px;font-weight:600;opacity:.72}
.lap,.tel,.tv{position:absolute;filter:drop-shadow(0 26px 34px rgb(11 16 32/.34))}
.lap{aspect-ratio:3540/2300}.lap>img,.tel>img{position:absolute;inset:0;width:100%;height:100%}
.lap i{position:absolute;overflow:hidden;background:#000;left:9.294%;top:9.478%;width:81.356%;height:81.043%;border-radius:1.2%/1.9%}
.tel{aspect-ratio:1350/2760}.tel i{position:absolute;overflow:hidden;background:#f6f7fb;left:5.333%;top:2.5%;width:89.333%;height:95%;border-radius:15.75%/7.25%}
i img{width:100%;height:100%;object-fit:cover;object-position:top}
.tv{padding:8px;background:#15181e;border-radius:10px}.tv img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:4px}
</style><div class="veil"></div><div class="txt"><div class="logo"><img src="${url("logo.svg")}">Dualo</div><h1>${title}</h1><div class="url">dualo.lyrad.dev</div></div>${art}`;

const tmp = mkdtempSync(join(tmpdir(), "og-"));
const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1200, height: 630 } });
for (const [id, [bg, dark, art, fr, en]] of Object.entries(L)) {
  if (only.length && !only.includes(id)) continue;
  for (const [lang, t] of [["fr", fr ?? PAGES.fr[id].h1], ["en", en ?? PAGES.en[id].h1]]) {
    const f = join(tmp, "p.html");
    writeFileSync(f, html(bg, dark, art, t));
    await page.goto(pathToFileURL(f).href, { waitUntil: "load" });
    await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
    const h = await page.evaluate(() => { const t = document.querySelector(".txt"); return t.scrollHeight - t.clientHeight; });
    if (h > 0) console.log("texte trop haut :", id, lang, h);
    await page.screenshot({ path: resolve(import.meta.dirname, `../public/og/${id}-${lang}.jpg`), type: "jpeg", quality: 86 });
  }
}
await b.close();
