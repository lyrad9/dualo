import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { getCache } from "@vercel/functions";

/*
 * Mise en relation de deux navigateurs pour la version web (/web).
 * Seuls passent ici le code, le nom des appareils et la description de la connexion WebRTC.
 * Les fichiers et les textes vont directement d'un navigateur à l'autre.
 *
 * Tout est rangé dans la mémoire temporaire de Vercel et s'efface seul après 10 minutes.
 * Chaque clé n'a qu'un seul auteur, donc deux écritures ne se gênent jamais :
 *   room/CODE (hôte) · req/CODE (invité) · offer/ID (hôte) · answer/ID (invité)
 */
const TTL = 600;
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sans I, L, O, 0, 1
const CODE = /^[A-HJKMNP-Z2-9]{6}$/;
const HEX = /^[a-f0-9]{32}$/;

/** Accès de courte durée au relais, pour deux appareils qui ne peuvent pas se joindre directement. Sans clé, la liaison reste directe. */
async function iceServers(): Promise<unknown[] | null> {
  const { TURN_KEY_ID: key, TURN_KEY_API_TOKEN: secret } = process.env;
  if (!key || !secret) return null;
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${key}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
      body: JSON.stringify({ ttl: 6 * 3600 }),
      signal: AbortSignal.timeout(4000),
    });
    return r.ok ? ((await r.json()) as { iceServers: unknown[] }).iceServers : null;
  } catch {
    return null;
  }
}

type Room = { token: string; at: number };
type Req = { id: string; n: string; name: string };
type Sdp = { n: string; sdp?: string; refused?: boolean };

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const text = (v: unknown, max: number) => (typeof v === "string" && v.length > 0 && v.length <= max ? v : null);

export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > 40_000) return json({ error: "size" }, 413);
  let b: Record<string, unknown>;
  try {
    b = JSON.parse(raw);
  } catch {
    return json({ error: "json" }, 400);
  }
  if (!b || typeof b !== "object") return json({ error: "json" }, 400);

  const cache = getCache({ namespace: "dualo-web" });
  const get = async <T>(key: string) => ((await cache.get(key)) as T | null | undefined) ?? null;
  const put = (key: string, value: unknown) => cache.set(key, value, { ttl: TTL });

  /* --- L'hôte ouvre une salle, ou reprend la sienne après un rechargement de la page. --- */
  if (b.op === "open") {
    if (typeof b.code === "string" && CODE.test(b.code) && typeof b.token === "string" && HEX.test(b.token)) {
      const room = await get<Room>(`room/${b.code}`);
      if (room && same(room.token, b.token)) {
        await put(`room/${b.code}`, { ...room, at: Date.now() });
        return json({ code: b.code, token: b.token });
      }
    }
    for (let i = 0; i < 5; i++) {
      const code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
      if (await get(`room/${code}`)) continue;
      const token = randomBytes(16).toString("hex");
      await put(`room/${code}`, { token, at: Date.now() } satisfies Room);
      return json({ code, token });
    }
    return json({ error: "busy" }, 503);
  }

  const code = typeof b.code === "string" && CODE.test(b.code) ? b.code : null;
  if (!code) return json({ error: "code" }, 404);

  /* --- Le relais : pour l'hôte à qui un appareil a écrit, et pour l'invité que l'hôte a accepté. --- */
  if (b.op === "ice") {
    const room = await get<Room>(`room/${code}`);
    const host = !!room && typeof b.token === "string" && same(room.token, b.token) && !!(await get(`req/${code}`));
    const guest = !!room && typeof b.id === "string" && HEX.test(b.id) && !!(await get<Sdp>(`offer/${b.id}`))?.sdp;
    return host || guest ? json({ iceServers: await iceServers() }) : json({ error: "gone" }, 410);
  }

  /* --- Côté hôte : il faut le jeton de la salle. --- */
  if (b.op === "wait" || b.op === "offer" || b.op === "refuse" || b.op === "close") {
    const room = await get<Room>(`room/${code}`);
    if (!room || typeof b.token !== "string" || !same(room.token, b.token)) return json({ error: "gone" }, 410);
    if (b.op === "close") {
      await cache.delete(`room/${code}`);
      return json({ ok: true });
    }
    if (b.op === "wait") {
      if (Date.now() - room.at > 120_000) await put(`room/${code}`, { ...room, at: Date.now() });
      const guest = await get<Req>(`req/${code}`);
      const id = typeof b.id === "string" && HEX.test(b.id) ? b.id : null;
      return json({ guest, answer: id ? await get<Sdp>(`answer/${id}`) : null });
    }
    if (typeof b.id !== "string" || !HEX.test(b.id)) return json({ error: "id" }, 400);
    const n = text(b.n, 40);
    if (!n) return json({ error: "n" }, 400);
    if (b.op === "refuse") {
      await put(`offer/${b.id}`, { n, refused: true } satisfies Sdp);
      return json({ ok: true });
    }
    const sdp = text(b.sdp, 30_000);
    if (!sdp) return json({ error: "sdp" }, 400);
    await put(`offer/${b.id}`, { n, sdp } satisfies Sdp);
    return json({ ok: true });
  }

  /* --- Côté invité : il lui faut le code, et son propre identifiant secret. --- */
  const id = typeof b.id === "string" && HEX.test(b.id) ? b.id : null;
  const n = text(b.n, 40);
  if (!id || !n) return json({ error: "id" }, 400);
  if (b.op === "join") {
    if (!(await get(`room/${code}`))) return json({ error: "code" }, 404);
    await put(`req/${code}`, { id, n, name: (text(b.name, 40) ?? "?").replace(/[\u0000-\u001f\u007f]/g, "") } satisfies Req);
    return json({ ok: true });
  }
  if (b.op === "poll") {
    const offer = await get<Sdp>(`offer/${id}`);
    return json({ offer: offer?.n === n ? offer : null });
  }
  if (b.op === "answer") {
    const sdp = text(b.sdp, 30_000);
    if (!sdp) return json({ error: "sdp" }, 400);
    await put(`answer/${id}`, { n, sdp } satisfies Sdp);
    return json({ ok: true });
  }
  return json({ error: "op" }, 400);
}
