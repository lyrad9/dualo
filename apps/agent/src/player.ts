import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { CACHE_DIR } from "./config.ts";
import { IS_MAC, IS_WIN } from "./platform.ts";
import { AGENT_DIR } from "./system.ts";
import * as unix from "./unix.ts";
import { HttpError } from "./http.ts";
import { sendInput } from "./remote.ts";

/**
 * Media remote: what is playing on the PC (Windows media sessions: Spotify, YouTube in a
 * browser, VLC…), play/pause/next/seek, the master volume, and a presentation clicker
 * (PowerPoint, PDF, Google Slides: arrow keys, F5, Échap, black screen).
 */

// ---------- media helper (tray/media.ps1), its own process: never slows the remote mouse ----------

let helper: ChildProcess | null = null;
let buf = "";
const waiters: { prefix: string; resolve: (l: string) => void }[] = [];

function ensureHelper(): ChildProcess {
  if (helper && helper.exitCode === null) return helper;
  helper = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", join(AGENT_DIR, "tray", "media.ps1")], {
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
  });
  helper.stdout?.setEncoding("utf8");
  helper.stdout?.on("data", (d: string) => {
    buf += d;
    let i: number;
    while ((i = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      const w = waiters.findIndex((x) => line.startsWith(x.prefix));
      if (w !== -1) waiters.splice(w, 1)[0].resolve(line);
    }
  });
  helper.stderr?.on("data", (d) => console.warn(`[média] ${String(d).trim()}`));
  helper.on("exit", () => (helper = null));
  return helper;
}

function query(cmd: string, prefix: string, timeoutMs: number): Promise<string> {
  return new Promise((resolve) => {
    const w = { prefix, resolve };
    waiters.push(w);
    ensureHelper().stdin?.write(cmd + "\n");
    setTimeout(() => {
      const i = waiters.indexOf(w);
      if (i !== -1) {
        waiters.splice(i, 1);
        resolve("");
      }
    }, timeoutMs);
  });
}

export function stopPlayer(): void {
  helper?.kill();
}

export const THUMB_FILE = join(CACHE_DIR, "player-thumb.jpg");

export type PlayerState = {
  /** False for VLC: play or pause is unknown. */
  stateKnown: boolean;
  volume: number;
  muted: boolean;
  playing: boolean;
  app: string;
  title: string;
  artist: string;
  album: string;
  position: number;
  duration: number;
  canSeek: boolean;
  thumb: string;
};

let last: PlayerState | null = null;
let lastAt = 0;
let pending: Promise<PlayerState> | null = null;

/** Friendly app name from its Windows id (Spotify.exe, Chrome, Microsoft.ZuneVideo_…!Microsoft.ZuneVideo). */
function appName(id: string): string {
  if (!id) return "";
  const known: [RegExp, string][] = [
    [/spotify/i, "Spotify"], [/chrome/i, "Chrome"], [/msedge|edge/i, "Edge"], [/firefox/i, "Firefox"],
    [/vlc/i, "VLC"], [/zunevideo/i, "Films et TV"], [/zunemusic|media\.player/i, "Lecteur multimédia"],
    [/deezer/i, "Deezer"], [/applemusic|itunes/i, "Apple Music"], [/brave/i, "Brave"], [/opera/i, "Opera"],
  ];
  for (const [re, name] of known) if (re.test(id)) return name;
  return id.replace(/\.exe$/i, "").replace(/^.*[\!]/, "").replace(/_.*$/, "");
}

export async function playerState(): Promise<PlayerState> {
  // Several viewers polling at once share one read.
  if (last && Date.now() - lastAt < 700) return last;
  pending ??= (async () => {
    try {
      if (!IS_WIN) {
        const p = await unix.playing(THUMB_FILE);
        last = { stateKnown: true, ...p, app: appName(p.app) };
        lastAt = Date.now();
        return last;
      }
      const line = await query("mediastate " + Buffer.from(THUMB_FILE, "utf8").toString("base64"), "mediastate ", 15000);
      if (!line) throw new HttpError(503, "Le PC ne répond pas");
      const s = JSON.parse(line.slice(11)) as PlayerState;
      s.app = appName(s.app);
      // A video opened straight from a link: the "title" is its address. Show the file name.
      if (/^(https?:\/\/)?[\w.-]+(:\d+)?\/\S*$/.test(s.title.replace(/ /g, "%20"))) {
        try {
          const u = new URL(s.title.includes("://") ? s.title.replace(/ /g, "%20") : "http://" + s.title.replace(/ /g, "%20"));
          const name = u.searchParams.get("path") ?? u.pathname;
          s.title = decodeURIComponent(name.split("/").filter(Boolean).pop() ?? s.title).replace(/\.[a-z0-9]{2,4}$/i, "");
        } catch {
          /* keep it */
        }
      }
      if (s.thumb && !existsSync(THUMB_FILE)) s.thumb = "";
      last = s;
      lastAt = Date.now();
      return s;
    } finally {
      pending = null;
    }
  })();
  return pending;
}

const KEYS: Record<string, { vk: number; ext?: boolean; shift?: boolean }> = {
  "slide-next": { vk: 39, ext: true },
  "slide-prev": { vk: 37, ext: true },
  "slide-start": { vk: 116 },
  "slide-here": { vk: 116, shift: true },
  "slide-end": { vk: 27 },
  "slide-black": { vk: 66 },
  "slide-white": { vk: 87 },
};

async function unixAction(action: string, value?: number): Promise<PlayerState> {
  const now = last ?? (await playerState());
  const percent = (n: number) => Math.round(Math.max(0, Math.min(100, n)));
  switch (action) {
    case "playpause":
    case "next":
    case "prev":
    case "stop":
      if (!(await unix.control(action))) sendInput(`mediakey ${action === "stop" ? "playpause" : action}`);
      break;
    case "seek":
      if (typeof value !== "number" || !Number.isFinite(value)) throw new HttpError(400, "Position manquante");
      await unix.control("seek", value);
      break;
    case "volume":
      if (typeof value !== "number" || !Number.isFinite(value)) throw new HttpError(400, "Volume manquant");
      await unix.setVolume(percent(value));
      break;
    case "volume-up":
    case "volume-down":
      await unix.setVolume(percent(now.volume + (action === "volume-up" ? 5 : -5)));
      break;
    case "mute":
      await unix.toggleMute(now.muted);
      break;
    default:
      throw new HttpError(400, "Action inconnue");
  }
  lastAt = 0; // read the new state now
  return playerState();
}

export async function playerAction(action: string, value?: number): Promise<PlayerState> {
  const k = KEYS[action];
  if (k) {
    if (k.shift) sendInput("key 16 down");
    sendInput(`key ${k.vk} tap${k.ext ? " ext" : ""}`);
    if (k.shift) sendInput("key 16 up");
    return last ?? playerState();
  }
  if (!IS_WIN) return unixAction(action, value);
  switch (action) {
    case "playpause":
    case "next":
    case "prev":
    case "stop":
      await query(`media ${action}`, "media ", 5000);
      break;
    case "seek":
      if (typeof value !== "number" || !Number.isFinite(value)) throw new HttpError(400, "Position manquante");
      await query(`media seek ${Math.max(0, value!).toFixed(1)}`, "media ", 5000);
      break;
    case "volume":
      if (typeof value !== "number" || !Number.isFinite(value)) throw new HttpError(400, "Volume manquant");
      await query(`vol ${Math.round(Math.max(0, Math.min(100, value!)))}`, "media ", 3000);
      break;
    case "volume-up":
    case "volume-down": {
      const cur = (last ?? (await playerState())).volume;
      await query(`vol ${Math.max(0, Math.min(100, cur + (action === "volume-up" ? 5 : -5)))}`, "media ", 3000);
      break;
    }
    case "mute":
      await query("mute", "media ", 3000);
      break;
    default:
      throw new HttpError(400, "Action inconnue");
  }
  lastAt = 0; // read the new state now
  return playerState();
}

// Load the media helpers once in the background, so the first visit is quick.
// (Not on macOS: reading Spotify or Music asks for a permission, better when the page is opened.)
if (!IS_MAC) setTimeout(() => void playerState().catch(() => {}), 4000).unref();
