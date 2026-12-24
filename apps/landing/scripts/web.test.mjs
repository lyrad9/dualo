/* La mise en relation de la version web, et l'accès au relais (voir agents.test.mjs pour lancer). */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

const URL_ = (process.env.URL ?? "http://localhost:3000").replace(/\/$/, "");
const hex = () => randomBytes(16).toString("hex");
const ask = async (body) => {
  const r = await fetch(`${URL_}/api/relay`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, data: await r.json() };
};

test("le relais n'est donné qu'à deux appareils que l'hôte a reliés", async () => {
  const { code, token } = (await ask({ op: "open" })).data;
  const id = hex(), n = hex();
  assert.equal((await ask({ op: "ice", code: "ZZZZZZ", token: hex() })).status, 410);
  assert.equal((await ask({ op: "ice", code, token })).status, 410, "personne n'a encore écrit");
  assert.equal((await ask({ op: "join", code, id, n, name: "Essai" })).status, 200);
  assert.equal((await ask({ op: "ice", code, id, n })).status, 410, "l'hôte n'a pas accepté");
  assert.equal((await ask({ op: "ice", code, token: hex() })).status, 410);
  const host = await ask({ op: "ice", code, token });
  assert.equal(host.status, 200);
  assert.equal((await ask({ op: "offer", code, token, id, n, sdp: "v=0" })).status, 200);
  const guest = await ask({ op: "ice", code, id, n });
  assert.equal(guest.status, 200);
  for (const { data } of [host, guest]) {
    // null : pas de clé sur ce serveur, la liaison reste directe
    if (data.iceServers) assert.ok(data.iceServers.some((s) => s.username && s.credential && [s.urls].flat().some((u) => u.startsWith("turns:"))));
  }
  await ask({ op: "close", code, token });
  assert.equal((await ask({ op: "ice", code, id, n })).status, 410, "salle fermée");
});

test("une demande mal formée est refusée", async () => {
  assert.equal((await ask({ op: "ice", code: "abc" })).status, 404);
  assert.equal((await ask({ op: "rien", code: "ABCDEF", id: hex(), n: hex() })).status, 400);
});
