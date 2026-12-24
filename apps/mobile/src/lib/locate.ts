import { sha256 } from "./sha256";

/**
 * Where is the PC now? Its address changes with the network: the home Wi-Fi, this phone's own
 * hotspot, or only the Internet. Every known address is tried at the same time. The PC proves that
 * it knows this phone (GET /api/hello) before it is given the phone's key.
 */
export type Place = { origin: string; away: boolean };
export type Known = { host: string; token: string; hosts: string[]; remoteUrl: string };

/** Addresses an iPhone gives on its hotspot (Android picks its own at random: the Internet address serves there). */
const HOTSPOT = Array.from({ length: 13 }, (_, i) => `172.20.10.${i + 2}`);

type Answer = "mine" | "other" | "none";

async function hello(origin: string, token: string, ms: number): Promise<Answer> {
  const nonce = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ms);
  try {
    const r = await fetch(`${origin}/api/hello?n=${nonce}`, { signal: stop.signal });
    const j = (await r.json()) as { proofs?: string[] };
    return Array.isArray(j.proofs) && j.proofs.includes(sha256(`${sha256(token)}:${nonce}`)) ? "mine" : "other";
  } catch {
    return "none";
  } finally {
    clearTimeout(timer);
  }
}

/** The PC answers but does not know this phone's key: only linking again helps. */
export const STRANGER = "stranger";

/** The network's own address first; the Internet one only if none answers within a moment. */
export async function locate(k: Known): Promise<Place | typeof STRANGER | null> {
  const port = k.host.split(":")[1] || "4747";
  const near = [...new Set([k.host, ...k.hosts, ...HOTSPOT.map((ip) => `${ip}:${port}`)])].filter(Boolean);
  const remote = k.remoteUrl.replace(/\/$/, "");
  let known: Answer = "none";
  let met = false;
  const local = new Promise<Place | null>((found) => {
    let left = near.length;
    for (const host of near)
      void hello(`http://${host}`, k.token, 2500).then((a) => {
        if (host === k.host) known = a;
        met ||= a === "other";
        if (a === "mine") found({ origin: `http://${host}`, away: false });
        if (!--left) found(null);
      });
  });
  const far = remote ? hello(remote, k.token, 10_000) : Promise.resolve<Answer>("none");
  const here = await local;
  if (here) return here;
  const there = await far;
  if (there === "mine") return { origin: remote, away: true };
  // The PC is there but no longer knows this phone (or is an older Dualo): it will say so itself.
  return (known as Answer) === "other" ? { origin: `http://${k.host}`, away: false } : met || there === "other" ? STRANGER : null;
}
