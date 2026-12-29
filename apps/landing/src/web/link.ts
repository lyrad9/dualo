/*
 * Liaison directe entre deux navigateurs (WebRTC), pour la version web de Dualo.
 * La page qui affiche le code est l'hôte ; celle qui le lit est l'invité. L'hôte doit accepter.
 * Ensuite tout passe par un canal de données chiffré, sans serveur au milieu : les deux appareils doivent être sur le même réseau.
 */
import { MAX_ENTRIES, pickFolder, sorted, type Dir, type Entry } from "./folders";
import { thumbnail } from "./preview";
import { zipFolder } from "./zip";

export type Phase = "opening" | "waiting" | "expired" | "asking" | "joining" | "connecting" | "on" | "lost" | "refused" | "badcode" | "failed" | "offline";

export type Item = {
  id: string;
  dir: "in" | "out";
  kind: "file" | "text";
  name: string;
  size: number;
  type: string;
  done: number;
  state: "wait" | "move" | "done" | "stopped" | "error";
  at: number;
  text?: string;
  url?: string;
  blob?: Blob;
  saved?: boolean;
  q?: string; // la demande de l'autre appareil à laquelle cet envoi répond
  pull?: string; // le chemin demandé ici, dans un dossier partagé de l'autre appareil
  view?: boolean; // demandé pour le regarder, pas pour l'enregistrer
};

export type Share = { id: string; name: string };

export type State = { phase: Phase; code: string; host: boolean; peer: string; ask: string; items: Item[]; mine: Share[]; theirs: Share[]; asks: Record<string, "wait" | "no"> };

type Ctl =
  | { t: "hi"; name: string }
  | { t: "text"; id: string; text: string }
  | { t: "file"; id: string; name: string; size: number; type: string; q?: string }
  | { t: "share"; list: Share[] }
  | { t: "ls"; q: string; path: string[] }
  | { t: "lsr"; q: string; list: Entry[]; end: boolean; ok: boolean }
  | { t: "pull"; q: string; path: string[]; d?: 1 } // d : le dossier entier, en ZIP
  | { t: "peek"; q: string; path: string[] }
  | { t: "pic"; q: string; url: string }
  | { t: "no"; q: string }
  | { t: "end"; id: string }
  | { t: "abort"; id: string }
  | { t: "stop"; id: string }
  | { t: "got"; id: string }
  | { t: "bye" };

const CHUNK = 64 * 1024 - 1024; // Safari n'accepte pas plus de 64 Ko par message
const HIGH = 4 * 1024 * 1024;
const LOW = 1024 * 1024;
const FOLD = 16 * 1024 * 1024; // au-delà, les morceaux passent dans un Blob, que le navigateur peut ranger sur le disque
const IDLE = 10 * 60_000;
const STUN: RTCIceServer[] = [{ urls: "stun:stun.cloudflare.com:3478" }];
export const MAX_TEXT = 15_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const hex = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

/* Un fichier reçu ne doit jamais pouvoir s'ouvrir comme une page de ce site. */
const SAFE = /^(image\/(?!svg)[\w.+-]+|video\/[\w.+-]+|audio\/[\w.+-]+|application\/pdf)$/;
const safeType = (t: string) => (SAFE.test(t) ? t : "application/octet-stream");

async function relay<T>(body: Record<string, unknown>): Promise<{ status: number; data: T | null }> {
  try {
    const r = await fetch("/api/relay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, data: r.ok ? ((await r.json()) as T) : null };
  } catch {
    return { status: 0, data: null };
  }
}

/** Attend que le navigateur ait trouvé ses adresses, sans dépasser 2,5 s. */
function gathered(pc: RTCPeerConnection) {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise<void>((done) => {
    const end = () => (pc.removeEventListener("icegatheringstatechange", on), clearTimeout(t), done());
    const on = () => pc.iceGatheringState === "complete" && end();
    const t = setTimeout(end, 2500);
    pc.addEventListener("icegatheringstatechange", on);
  });
}

const START: State = { phase: "opening", code: "", host: true, peer: "", ask: "", items: [], mine: [], theirs: [], asks: {} };

export class Link {
  private state = START;
  private subs = new Set<() => void>();
  private run = 0; // chaque nouveau rôle annule les boucles du précédent
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private token = "";
  private id = "";
  private approved = new Set<string>();
  private decide: ((ok: boolean) => void) | null = null;
  private files = new Map<string, File>();
  private pumping = false;
  private halted = new Set<string>();
  private inbox: { id: string; size: number; type: string; got: number; parts: BlobPart[]; loose: number; shown: number } | null = null;

  private dirs = new Map<string, Dir>(); // mes dossiers partagés
  private guest = "";
  private era = 0; // change dès que les partages sont oubliés
  private lists = new Map<string, { got: Entry[]; done: (l: Entry[] | null) => void }>();
  private pulls = new Map<string, { key: string; view: boolean }>(); // demande → chemin

  private pics = new Map<string, string>(); // chemin → aperçu déjà reçu
  private looks = new Map<string, (url: string) => void>();
  private queue: (() => void)[] = [];
  private looking = 0;
  private drawing: Promise<unknown> = Promise.resolve();

  constructor(private me: string) {}

  subscribe = (fn: () => void) => (this.subs.add(fn), () => void this.subs.delete(fn));
  get = () => this.state;
  private set(p: Partial<State>) {
    this.state = { ...this.state, ...p };
    this.subs.forEach((f) => f());
  }
  private item(id: string, p: Partial<Item>) {
    this.set({ items: this.state.items.map((i) => (i.id === id ? { ...i, ...p } : i)) });
  }
  private find = (id: string) => this.state.items.find((i) => i.id === id);

  /** Arrête tout : les boucles d'attente s'éteignent au prochain tour. */
  end() {
    this.run++;
    this.drop();
  }

  /* ------------------------------------------------ hôte */
  async host(fresh = false) {
    const run = ++this.run;
    this.drop();
    this.forget();
    this.set({ phase: "opening", host: true, code: "", peer: "", ask: "" });
    let old: { code?: string; token?: string; approved?: string[] } = {};
    if (!fresh) try { old = JSON.parse(sessionStorage.getItem("dualo-host") ?? "{}"); } catch {}
    const r = await relay<{ code: string; token: string }>({ op: "open", code: old.code, token: old.token });
    if (run !== this.run) return;
    if (!r.data) return this.set({ phase: "offline" });
    const { code, token } = r.data;
    this.token = token;
    this.approved = new Set(code === old.code ? old.approved : []);
    this.keep(code);
    this.set({ phase: "waiting", code });
    this.wait(run, code);
  }
  private keep(code: string) {
    try { sessionStorage.setItem("dualo-host", JSON.stringify({ code, token: this.token, approved: [...this.approved] })); } catch {}
  }

  /** Guette les demandes tant que personne n'est relié, puis reprend si la liaison tombe. */
  private async wait(run: number, code: string) {
    let since = Date.now(), seen = "", misses = 0, gone = 0;
    while (run === this.run) {
      if (this.state.phase === "on") { since = Date.now(); await sleep(1000); continue; }
      if (Date.now() - since > IDLE) return this.set({ phase: "expired" });
      const r = await relay<{ guest: { id: string; n: string; name: string } | null }>({ op: "wait", code, token: this.token });
      if (run !== this.run) return;
      // la mémoire du site met parfois une seconde ou deux à se mettre à jour : une seule réponse ne suffit pas
      if (r.status === 410 && ++gone < 4) { await sleep(1000); continue; }
      if (r.status === 410) return this.set({ phase: "expired" });
      if (!r.data) { if (++misses > 5) return this.set({ phase: "offline" }); await sleep(2000); continue; }
      misses = gone = 0;
      const g = r.data.guest;
      if (g && g.n !== seen) {
        seen = g.n;
        let ok = this.approved.has(g.id);
        if (!ok) {
          this.set({ phase: "asking", ask: g.name });
          ok = await new Promise<boolean>((res) => (this.decide = res));
          this.decide = null;
          if (run !== this.run) return;
        }
        if (!ok) {
          await relay({ op: "refuse", code, token: this.token, id: g.id, n: g.n });
          this.set({ phase: "waiting", ask: "" });
        } else {
          this.approved.add(g.id);
          this.keep(code);
          if (g.id !== this.guest) this.forget(); // un dossier partagé avec un appareil ne l'est pas avec le suivant
          this.guest = g.id;
          this.set({ phase: "connecting", ask: "", peer: g.name });
          const linked = await this.offer(run, code, g.id, g.n);
          if (run !== this.run) return;
          if (linked === null) continue; // sa page a été rechargée : on répond tout de suite à sa nouvelle demande
          if (!linked) this.set({ phase: "failed" });
        }
        since = Date.now();
      }
      await sleep(this.state.phase === "failed" ? 2500 : 1400);
    }
  }
  answerAsk(ok: boolean) { this.decide?.(ok); }

  private async offer(run: number, code: string, id: string, n: string) {
    const pc = this.fresh();
    this.wire(pc.createDataChannel("dualo", { ordered: true }), pc);
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    if (run !== this.run) return false;
    await relay({ op: "offer", code, token: this.token, id, n, sdp: pc.localDescription!.sdp });
    const end = Date.now() + 30_000;
    let set = false;
    while (run === this.run && Date.now() < end && pc.connectionState !== "failed") {
      if (this.state.phase === "on") return true;
      if (!set) {
        const r = await relay<{ guest: { n: string } | null; answer: { n: string; sdp: string } | null }>({ op: "wait", code, token: this.token, id });
        if (r.data?.guest && r.data.guest.n !== n) return null;
        if (r.data?.answer?.n === n) {
          set = true;
          try { await pc.setRemoteDescription({ type: "answer", sdp: r.data.answer.sdp }); } catch { return false; }
        }
      }
      await sleep(set ? 200 : 700);
    }
    return this.state.phase === "on";
  }

  /* ------------------------------------------------ invité */
  async join(code: string, again = false) {
    const run = ++this.run;
    this.drop();
    if (!again) this.forget();
    if (!this.id) {
      try { this.id = sessionStorage.getItem("dualo-guest") ?? ""; } catch {}
      if (!/^[a-f0-9]{32}$/.test(this.id)) this.id = hex();
      try { sessionStorage.setItem("dualo-guest", this.id); } catch {}
    }
    const n = hex();
    this.set({ phase: again ? "lost" : "joining", host: false, code, ask: "" });
    let r = await relay({ op: "join", code, id: this.id, n, name: this.me });
    for (let i = 0; i < 2 && r.status === 404 && run === this.run; i++) { // un code tout neuf peut ne pas être connu tout de suite
      await sleep(900);
      r = await relay({ op: "join", code, id: this.id, n, name: this.me });
    }
    if (run !== this.run) return;
    if (r.status === 404) return this.set({ phase: "badcode" });
    if (!r.data) return this.set({ phase: "offline" });
    const end = Date.now() + (again ? 60_000 : 180_000);
    while (run === this.run && Date.now() < end) {
      const p = await relay<{ offer: { sdp?: string; refused?: boolean } | null }>({ op: "poll", code, id: this.id, n });
      if (run !== this.run) return;
      const o = p.data?.offer;
      if (o?.refused) return this.set({ phase: "refused" });
      if (o?.sdp) {
        if (!again) this.set({ phase: "connecting" });
        const pc = this.fresh();
        pc.ondatachannel = (e) => this.wire(e.channel, pc);
        try {
          await pc.setRemoteDescription({ type: "offer", sdp: o.sdp });
          await pc.setLocalDescription(await pc.createAnswer());
        } catch { return this.set({ phase: "failed" }); }
        await gathered(pc);
        if (run !== this.run) return;
        await relay({ op: "answer", code, id: this.id, n, sdp: pc.localDescription!.sdp });
        const stop = Date.now() + 25_000;
        while (run === this.run && Date.now() < stop && this.state.phase !== "on" && pc.connectionState !== "failed") await sleep(200);
        if (run === this.run && this.state.phase !== "on") this.set({ phase: "failed" });
        return;
      }
      await sleep(1000);
    }
    if (run === this.run) this.set({ phase: "failed" });
  }

  /* ------------------------------------------------ connexion */
  private fresh() {
    this.drop();
    const pc = new RTCPeerConnection({ iceServers: STUN });
    this.pc = pc;
    let timer: ReturnType<typeof setTimeout> | undefined;
    pc.onconnectionstatechange = () => {
      clearTimeout(timer);
      if (this.pc !== pc) return;
      if (pc.connectionState === "failed") this.lost(pc);
      if (pc.connectionState === "disconnected") timer = setTimeout(() => this.pc === pc && pc.connectionState === "disconnected" && this.lost(pc), 5000);
    };
    return pc;
  }
  private drop() {
    const { pc, dc } = this;
    this.pc = null;
    this.dc = null;
    this.inbox = null;
    this.lists.forEach((l) => l.done(null));
    this.lists.clear();
    this.looks.forEach((done) => done(""));
    try { dc?.close(); } catch {}
    try { pc?.close(); } catch {}
  }
  private wire(dc: RTCDataChannel, pc: RTCPeerConnection) {
    this.dc = dc;
    dc.binaryType = "arraybuffer";
    dc.bufferedAmountLowThreshold = LOW;
    const open = () => {
      if (this.dc !== dc) return;
      this.set({ phase: "on" });
      this.send({ t: "hi", name: this.me });
      this.announce();
      this.pump();
    };
    dc.onopen = open;
    dc.onclose = () => this.dc === dc && this.lost(pc);
    dc.onmessage = (e) => this.dc === dc && this.receive(e.data);
    if (dc.readyState === "open") open();
  }
  private lost(pc: RTCPeerConnection) {
    if (this.pc !== pc) return;
    const was = this.state.phase === "on";
    this.drop();
    if (!was) return;
    // les envois en cours repartiront du début ; les réceptions en cours sont annoncées de nouveau par l'autre appareil
    this.set({
      phase: "lost",
      items: this.state.items.filter((i) => i.dir === "out" || i.state !== "move").map((i) => (i.dir === "out" && i.state === "move" ? { ...i, state: "wait", done: 0 } : i)),
    });
    if (!this.state.host) this.join(this.state.code, true);
  }
  /** Coupe la liaison des deux côtés. */
  leave() {
    this.send({ t: "bye" });
    const { host, code } = this.state;
    if (host) relay({ op: "close", code, token: this.token });
    setTimeout(() => this.host(true), 150); // le temps que « bye » parte
  }
  private send(m: Ctl) {
    try {
      if (this.dc?.readyState === "open") this.dc.send(JSON.stringify(m));
    } catch {}
  }

  /* ------------------------------------------------ dossiers partagés */
  private forget() {
    this.era++;
    this.dirs.clear();
    this.pulls.clear();
    this.pics.clear();
    this.set({ mine: [], theirs: [], asks: {} });
  }
  private announce() { this.send({ t: "share", list: this.state.mine }); }
  async share() {
    const era = this.era;
    const f = await pickFolder();
    // la liaison a pu changer pendant le choix : ce dossier n'était pas pour un autre appareil
    if (!f || era !== this.era) return;
    const id = hex();
    this.dirs.set(id, f.dir);
    this.set({ mine: [...this.state.mine, { id, name: f.name.slice(0, 250) }] });
    this.announce();
  }
  unshare(id: string) {
    this.dirs.delete(id);
    this.set({ mine: this.state.mine.filter((s) => s.id !== id) });
    this.announce();
  }
  private async at(path: unknown): Promise<Dir> {
    if (!Array.isArray(path) || path.length > 100 || path.some((p) => typeof p !== "string")) throw new Error("chemin");
    let d = this.dirs.get(path[0]);
    if (!d) throw new Error("dossier");
    for (const n of path.slice(1)) d = await d.dir(n);
    return d;
  }
  private async reply(q: string, path: unknown) {
    const dc = this.dc;
    let list: Entry[] = [], ok = true;
    try { list = sorted(await (await this.at(path)).list()); } catch { ok = false; }
    if (this.dc !== dc) return;
    // un message ne doit pas dépasser 64 Ko : une longue liste part en plusieurs fois
    let part: Entry[] = [], size = 0;
    for (const e of list) {
      part.push(e);
      size += e.n.length * 3 + 40;
      if (size > 40_000) { this.send({ t: "lsr", q, list: part, end: false, ok }); part = []; size = 0; }
    }
    this.send({ t: "lsr", q, list: part, end: true, ok });
  }
  private async give(q: string, path: unknown, whole: boolean) {
    const dc = this.dc;
    try {
      const names = path as string[];
      if (whole) {
        const dir = await this.at(path);
        const name = names.length > 1 ? names[names.length - 1] : this.state.mine.find((s) => s.id === names[0])!.name;
        const zip = await zipFolder(dir, () => this.dc === dc && this.dirs.has(names[0]));
        if (this.dc === dc && this.dirs.has(names[0])) this.addFiles([new File([zip], `${name}.zip`, { type: "application/zip" })], q);
        else if (this.dc === dc) this.send({ t: "no", q });
        return;
      }
      const file = await (await this.at(names.slice(0, -1))).file(names[names.length - 1]);
      if (this.dc === dc) this.addFiles([file], q);
    } catch { if (this.dc === dc) this.send({ t: "no", q }); }
  }
  /** Le contenu d'un dossier de l'autre appareil, ou null s'il ne répond pas. */
  ls(path: string[]): Promise<Entry[] | null> {
    if (this.dc?.readyState !== "open") return Promise.resolve(null);
    const q = hex();
    return new Promise((res) => {
      const done = (l: Entry[] | null) => { clearTimeout(t); this.lists.delete(q); res(l); };
      const t = setTimeout(() => done(null), 30_000);
      this.lists.set(q, { got: [], done });
      this.send({ t: "ls", q, path });
    });
  }
  /** Demande un fichier d'un dossier de l'autre appareil, ou le dossier entier (`whole`) ; il arrive comme un envoi ordinaire. */
  pull(path: string[], view = false, whole = false) {
    if (this.dc?.readyState !== "open") return;
    const q = hex(), key = JSON.stringify(path);
    this.pulls.set(q, { key, view });
    this.set({ asks: { ...this.state.asks, [key]: "wait" } });
    this.send({ t: "pull", q, path, ...(whole ? { d: 1 as const } : {}) });
  }
  /** L'aperçu d'une image de l'autre appareil, ou "" s'il n'y en a pas. Trois demandes à la fois, la dernière image affichée d'abord. */
  async peek(path: string[], wanted: () => boolean): Promise<string> {
    const key = JSON.stringify(path), had = this.pics.get(key);
    if (had !== undefined) return had;
    if (this.looking >= 3) await new Promise<void>((go) => this.queue.push(go));
    this.looking++;
    try {
      if (!wanted() || this.dc?.readyState !== "open") return "";
      const q = hex(), era = this.era;
      const url = await new Promise<string>((res) => {
        const done = (u: string) => { clearTimeout(t); this.looks.delete(q); res(u); };
        const t = setTimeout(() => done(""), 40_000);
        this.looks.set(q, done);
        this.send({ t: "peek", q, path });
      });
      if (url && era === this.era) this.pics.set(key, url);
      return url;
    } finally {
      this.looking--;
      this.queue.pop()?.();
    }
  }
  private draw(q: string, path: unknown) {
    const dc = this.dc;
    // une image à la fois : une photo ouverte prend beaucoup de mémoire
    this.drawing = this.drawing.then(async () => {
      if (this.dc !== dc) return;
      let url = "";
      try {
        const names = path as string[];
        url = await thumbnail(await (await this.at(names.slice(0, -1))).file(names[names.length - 1]));
      } catch {}
      if (this.dc === dc) this.send({ t: "pic", q, url });
    });
  }
  private answered(key: string, no = false) {
    const { [key]: _, ...asks } = this.state.asks;
    this.set({ asks: no ? { ...asks, [key]: "no" } : asks });
  }

  /* ------------------------------------------------ envoi */
  addFiles(list: Iterable<File>, q?: string) {
    const items: Item[] = [];
    for (const f of list) {
      const id = hex();
      this.files.set(id, f);
      items.push({ id, dir: "out", kind: "file", name: f.name || "fichier", size: f.size, type: f.type, done: 0, state: "wait", at: Date.now(), q, url: /^image\/(?!svg)/.test(f.type) ? URL.createObjectURL(f) : undefined });
    }
    if (!items.length) return;
    this.set({ items: [...items.reverse(), ...this.state.items] });
    this.pump();
  }
  sendText(text: string) {
    const t = text.trim().slice(0, MAX_TEXT);
    if (!t || this.dc?.readyState !== "open") return false;
    const id = hex();
    this.send({ t: "text", id, text: t });
    this.set({ items: [{ id, dir: "out", kind: "text", name: "", size: 0, type: "", done: 0, state: "done", at: Date.now(), text: t }, ...this.state.items] });
    return true;
  }
  stop(id: string) {
    const i = this.find(id);
    if (!i || (i.state !== "wait" && i.state !== "move")) return;
    if (i.dir === "in") {
      this.send({ t: "stop", id });
      if (this.inbox?.id === id) this.inbox = null;
    } else {
      if (i.state === "wait" && i.q) this.send({ t: "no", q: i.q }); // l'autre appareil l'attend
      this.halted.add(id);
    }
    this.item(id, { state: "stopped" });
  }
  retry(id: string) {
    if (!this.files.has(id)) return;
    this.halted.delete(id);
    this.item(id, { state: "wait", done: 0 });
    this.pump();
  }
  remove(id: string) {
    const i = this.find(id);
    if (!i) return;
    this.stop(id);
    if (i.url) URL.revokeObjectURL(i.url);
    this.files.delete(id);
    this.set({ items: this.state.items.filter((x) => x.id !== id) });
  }
  saved(id: string) { this.item(id, { saved: true }); }

  private async pump() {
    if (this.pumping) return;
    this.pumping = true;
    try {
      for (;;) {
        const dc = this.dc;
        const next = this.state.items.findLast((i) => i.dir === "out" && i.kind === "file" && i.state === "wait");
        if (!next || dc?.readyState !== "open") return;
        const file = this.files.get(next.id)!;
        this.item(next.id, { state: "move", done: 0 });
        this.send({ t: "file", id: next.id, name: next.name.slice(0, 250), size: file.size, type: file.type.slice(0, 100), q: next.q });
        let ok = true, shown = 0;
        try {
          // on lit par blocs d'un Mo : bien plus rapide qu'une lecture par morceau
          for (let at = 0; at < file.size && ok; at += 1024 * 1024 - ((1024 * 1024) % CHUNK)) {
            const size = 1024 * 1024 - ((1024 * 1024) % CHUNK);
            const buf = await file.slice(at, at + size).arrayBuffer();
            for (let k = 0; k < buf.byteLength && ok; k += CHUNK) {
              if (dc.bufferedAmount > HIGH) await this.drain(dc);
              if (this.dc !== dc || dc.readyState !== "open") return; // liaison perdue : lost() l'a déjà remis en attente
              if (this.halted.has(next.id)) { ok = false; break; }
              dc.send(buf.slice(k, k + CHUNK));
              if (Date.now() - shown > 120) {
                shown = Date.now();
                this.item(next.id, { done: Math.max(0, at + k + CHUNK - dc.bufferedAmount) });
              }
            }
          }
        } catch {
          // fichier déplacé ou effacé pendant l'envoi
          if (this.dc !== dc) return;
          ok = false;
          this.item(next.id, { state: "error" });
        }
        this.halted.delete(next.id);
        this.send({ t: ok ? "end" : "abort", id: next.id });
      }
    } finally {
      this.pumping = false;
      // la liaison a pu revenir pendant que cette boucle se terminait
      if (this.dc?.readyState === "open" && this.state.items.some((i) => i.dir === "out" && i.kind === "file" && i.state === "wait")) this.pump();
    }
  }
  private drain(dc: RTCDataChannel) {
    return new Promise<void>((done) => {
      const end = () => (dc.removeEventListener("bufferedamountlow", end), dc.removeEventListener("close", end), clearInterval(t), done());
      // une connexion fermée de notre côté n'émet pas toujours « close »
      const t = setInterval(() => (this.dc !== dc || dc.readyState !== "open" || dc.bufferedAmount <= LOW) && end(), 500);
      dc.addEventListener("bufferedamountlow", end);
      dc.addEventListener("close", end);
    });
  }

  /* ------------------------------------------------ réception */
  private receive(data: string | ArrayBuffer) {
    if (typeof data !== "string") {
      const b = this.inbox;
      if (!b) return; // réception annulée : on ignore ce qui était déjà en route
      b.got += data.byteLength;
      if (b.got > b.size) {
        this.inbox = null;
        this.send({ t: "stop", id: b.id });
        return this.item(b.id, { state: "error" });
      }
      b.parts.push(data);
      b.loose += data.byteLength;
      if (b.loose > FOLD) { b.parts = [new Blob(b.parts)]; b.loose = 0; }
      if (Date.now() - b.shown > 120) { b.shown = Date.now(); this.item(b.id, { done: b.got }); }
      return;
    }
    let m: Ctl;
    try { m = JSON.parse(data); } catch { return; }
    const now = Date.now();
    if (m.t === "hi") return this.set({ peer: String(m.name).slice(0, 40) });
    if (m.t === "bye") return void this.host(true);
    if (m.t === "text") {
      return this.set({ items: [{ id: String(m.id), dir: "in", kind: "text", name: "", size: 0, type: "", done: 0, state: "done", at: now, text: String(m.text).slice(0, MAX_TEXT) }, ...this.state.items] });
    }
    if (m.t === "share") {
      const list = Array.isArray(m.list) ? m.list.slice(0, 50).map((s) => ({ id: String(s?.id), name: String(s?.name).slice(0, 250) })) : [];
      return this.set({ theirs: list, asks: {} });
    }
    if (m.t === "ls") return void this.reply(String(m.q), m.path);
    if (m.t === "pull") return void this.give(String(m.q), m.path, m.d === 1);
    if (m.t === "peek") return this.draw(String(m.q), m.path);
    if (m.t === "pic") return this.looks.get(m.q)?.(/^data:image\/jpeg;base64,[\w+/=]{1,50000}$/.test(m.url) ? m.url : "");
    if (m.t === "lsr") {
      const l = this.lists.get(m.q);
      if (!l) return;
      if (!m.ok || !Array.isArray(m.list)) return l.done(null);
      for (const e of m.list) if (l.got.length <= MAX_ENTRIES) l.got.push({ n: String(e.n), ...(e.d ? { d: 1 as const } : { s: Number(e.s) || 0 }) });
      return m.end ? l.done(l.got) : undefined;
    }
    if (m.t === "no") {
      const key = this.pulls.get(m.q);
      this.pulls.delete(m.q);
      return key ? this.answered(key.key, true) : undefined;
    }
    if (m.t === "file") {
      const size = Number(m.size), id = String(m.id);
      if (!Number.isFinite(size) || size < 0) return;
      const type = safeType(String(m.type));
      this.inbox = { id, size, type, got: 0, parts: [], loose: 0, shown: 0 };
      const row: Item = { id, dir: "in", kind: "file", name: String(m.name).slice(0, 250), size, type, done: 0, state: "move", at: now };
      const mine = m.q ? this.pulls.get(m.q) : undefined;
      if (mine) Object.assign(row, { pull: mine.key, view: mine.view });
      if (row.pull) this.answered(row.pull);
      return this.set({ items: [row, ...this.state.items.filter((i) => i.id !== id)] });
    }
    if (m.t === "end") {
      const b = this.inbox;
      if (!b || b.id !== m.id) return;
      this.inbox = null;
      if (b.got !== b.size) return this.item(b.id, { state: "error" });
      const blob = new Blob(b.parts, { type: b.type });
      this.item(b.id, { state: "done", done: b.size, blob, url: URL.createObjectURL(blob) });
      return this.send({ t: "got", id: b.id });
    }
    if (m.t === "abort") {
      if (this.inbox?.id === m.id) this.inbox = null;
      const i = this.find(m.id);
      if (i?.dir === "in" && i.state === "move") this.item(m.id, { state: "stopped" });
      return;
    }
    const out = this.find(m.id);
    if (out?.dir !== "out") return;
    if (m.t === "got") this.item(m.id, { state: "done", done: out.size });
    if (m.t === "stop" && (out.state === "move" || out.state === "wait")) { this.halted.add(m.id); this.item(m.id, { state: "stopped" }); }
  }
}
