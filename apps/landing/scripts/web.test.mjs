/* La mise en relation de la version web (voir agents.test.mjs pour lancer). */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

const URL_ = (process.env.URL ?? "http://localhost:3000").replace(/\/$/, "");
const hex = () => randomBytes(16).toString("hex");
const ask = async (body) => {
  const r = await fetch(`${URL_}/api/relay`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, data: await r.json() };
};

test("deux appareils se trouvent avec le code, et l'hôte garde la main", async () => {
  const { code, token } = (await ask({ op: "open" })).data;
  const id = hex(), n = hex();
  assert.equal((await ask({ op: "join", code, id, n, name: "Essai" })).status, 200);
  assert.equal((await ask({ op: "wait", code, token })).data.guest.name, "Essai");
  assert.equal((await ask({ op: "wait", code, token: hex() })).status, 410, "mauvais jeton");
  assert.equal((await ask({ op: "poll", code, id, n })).data.offer, null, "l'hôte n'a pas accepté");
  assert.equal((await ask({ op: "offer", code, token, id, n, sdp: "v=0" })).status, 200);
  assert.equal((await ask({ op: "poll", code, id, n })).data.offer.sdp, "v=0");
  assert.equal((await ask({ op: "answer", code, id, n, sdp: "v=1" })).status, 200);
  assert.equal((await ask({ op: "wait", code, token, id })).data.answer.sdp, "v=1");
  await ask({ op: "close", code, token });
  assert.equal((await ask({ op: "join", code, id, n, name: "Essai" })).status, 404, "salle fermée");
});

test("une demande mal formée est refusée", async () => {
  assert.equal((await ask({ op: "wait", code: "abc" })).status, 404);
  assert.equal((await ask({ op: "rien", code: "ABCDEF", id: hex(), n: hex() })).status, 400);
});
