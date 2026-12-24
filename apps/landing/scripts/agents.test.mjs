/*
 * Ce que voient les agents IA et les moteurs de recherche, sur un site qui tourne :
 *   npm run build && npm start        puis, à côté :  npm test
 *   URL=https://dualo.lyrad.dev npm test
 */
import assert from "node:assert/strict";
import { test } from "node:test";

const URL_ = (process.env.URL ?? "http://localhost:3000").replace(/\/$/, "");
const get = (path, accept, init) => fetch(URL_ + path, { headers: accept ? { accept } : {}, ...init });
const MD = "text/markdown", BROWSER = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
const type = (r) => r.headers.get("content-type") ?? "", vary = (r) => (r.headers.get("vary") ?? "").toLowerCase();
const sitemap = async () => [...(await (await get("/sitemap.xml")).text()).matchAll(/<loc>([^<]+)/g)].map((m) => new URL(m[1]).pathname);

test("chaque page du plan du site existe en HTML et en Markdown", async () => {
  const pages = await sitemap();
  assert.ok(pages.length >= 24);
  await Promise.all(pages.map(async (p) => {
    const [html, md] = await Promise.all([get(p, BROWSER), get(p, MD)]);
    assert.equal(html.status, 200, p);
    assert.match(type(html), /^text\/html/, p);
    assert.match(vary(html), /\baccept\b/, `${p} : Vary du HTML`);
    assert.equal(md.status, 200, p);
    assert.match(type(md), /^text\/markdown/, p);
    assert.match(vary(md), /\baccept\b/, `${p} : Vary du Markdown`);
    const text = await md.text();
    assert.match(text, /^# .+/, p);
    assert.ok(text.length > 300, p);
    assert.doesNotMatch(text, /undefined|\[object|<\/?[a-z]+>/, p);
  }));
});

test("le format suit les préférences de l'en-tête Accept", async () => {
  const kind = async (accept) => type(await get("/", accept)).split(";")[0];
  assert.equal(await kind("text/markdown, text/html;q=0.9"), MD);
  assert.equal(await kind("text/markdown, text/html, */*"), MD);
  assert.equal(await kind("text/html, text/markdown;q=0.5"), "text/html");
  assert.equal(await kind("text/html, text/markdown;q=0"), "text/html");
  assert.equal(await kind("*/*"), "text/html");
});

test("une adresse inconnue répond 404, en Markdown pour un agent", async () => {
  for (const p of ["/cette-page-n-existe-pas", "/en/nope/nope", "/constructor"]) {
    const md = await get(p, MD);
    assert.equal(md.status, 404, p);
    assert.match(type(md), /^text\/markdown/);
    const text = await md.text();
    assert.ok(text.length > 20 && text.includes("/llms.txt") && text.includes("/sitemap.xml"));
    const html = await get(p, BROWSER);
    assert.equal(html.status, 404, p);
    assert.match(type(html), /^text\/html/);
  }
});

test("llms.txt dit quand se servir de Dualo, et ses liens marchent", async () => {
  const r = await get("/llms.txt");
  assert.equal(r.status, 200);
  assert.match(type(r), /^text\/plain/);
  const text = await r.text();
  assert.match(text, /^# Dualo\n\n> /);
  for (const h of ["## When to use Dualo", "## When not to use Dualo", "## How an agent should use this site"]) assert.ok(text.includes(h), h);
  const links = [...text.matchAll(/\]\(https:\/\/dualo\.lyrad\.dev([^)]*)\)/g)].map((m) => m[1]);
  assert.ok(links.length > 15);
  await Promise.all(links.map(async (l) => assert.equal((await get(l)).status, 200, l)));
});

test("la page d'accueil se lit sans JavaScript", async () => {
  for (const p of ["/", "/en"]) {
    const html = (await (await get(p, BROWSER)).text()).replace(/<(script|style|noscript|template)[\s\S]*?<\/\1>/g, "");
    const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const levels = [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
    assert.equal(levels[0], 1, `${p} : le premier titre est un h1`);
    assert.equal(levels.filter((l) => l === 1).length, 1);
    levels.forEach((l, i) => i && assert.ok(l <= levels[i - 1] + 1, `${p} : saut de titre h${levels[i - 1]} → h${l}`));
    assert.ok(text.length > 5000);
    assert.ok(text.length / html.length > 0.06, `${p} : ${((100 * text.length) / html.length).toFixed(1)} % de texte`);
  }
});

test("les données structurées et les icônes", async () => {
  const html = await (await get("/en", BROWSER)).text();
  const graph = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1])["@graph"];
  const org = graph.find((x) => x["@type"] === "Organization"), app = graph.find((x) => x["@type"] === "SoftwareApplication");
  assert.ok(org.knowsAbout.length && org.contactPoint.contactType && app.keywords);
  const icons = [...new Set([...html.matchAll(/src="(\/icones\/[^"]+)"/g)].map((m) => m[1]))];
  assert.ok(icons.length > 10);
  await Promise.all(icons.map(async (i) => {
    const r = await get(i);
    assert.equal(r.status, 200, i);
    assert.match(type(r), /^image\/svg\+xml/);
    assert.match(await r.text(), /^<svg xmlns=/);
  }));
  assert.equal((await get("/icones/rien-blue.svg")).status, 404);
});
