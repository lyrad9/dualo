import { execFile, spawn, type ChildProcess } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { HELPER, IS_MAC } from "./platform.ts";

/** macOS and Linux versions of what the agent asks Windows elsewhere. */

/** Start a program and forget it. A missing one is reported, it never stops Dualo. */
export function launch(file: string, args: string[]): void {
  const p = spawn(file, args, { detached: true, stdio: "ignore" });
  p.on("error", (e) => console.warn(`[${file}] ${e.message}`));
  p.unref();
}

/** Run a program and read what it prints ("" when it fails or is missing). */
export function read(file: string, args: string[], timeout = 5000): Promise<string> {
  return new Promise((done) =>
    execFile(file, args, { timeout, env: { ...process.env, LC_ALL: "C" }, encoding: "utf8" }, (err, out) => done(err ? "" : out.trim())),
  );
}

/** Open a link, a file or an app with what goes with it. */
export function open(target: string): void {
  // "youtube.com", typed without https://
  if (/^[\w-]+(\.[\w-]+)+(\/|$)/.test(target) && !existsSync(target)) target = `https://${target}`;
  if (IS_MAC && !/[/:]/.test(target)) launch("open", ["-a", target]);
  else launch(IS_MAC ? "open" : "xdg-open", [target]);
}

/** Show a file in the Finder or the file manager. */
export function reveal(path: string): void {
  if (IS_MAC) return launch("open", ["-R", path]);
  // Commas separate the items of the array: they must be escaped.
  const uri = pathToFileURL(path).href.replace(/,/g, "%2C");
  const args = ["--session", "--print-reply", "--dest=org.freedesktop.FileManager1", "/org/freedesktop/FileManager1", "org.freedesktop.FileManager1.ShowItems", `array:string:${uri}`, "string:"];
  void read("dbus-send", args).then((out) => {
    if (!out) launch("xdg-open", [dirname(path)]);
  });
}

// ---------- trash ----------

/** Move files to the Trash. Returns the ones that stayed. */
export async function trash(paths: string[]): Promise<string[]> {
  if (IS_MAC) {
    return new Promise((done, fail) => {
      const p = execFile(HELPER, ["trash"], { timeout: 120_000 }, (err, out) => (err ? fail(err) : done(out.split("\n").filter(Boolean))));
      p.stdin?.on("error", () => {});
      p.stdin?.end(paths.join("\n") + "\n");
    });
  }
  const failed: string[] = [];
  for (const path of paths) {
    await read("gio", ["trash", "--", path], 60_000);
    if (existsSync(path)) failed.push(path);
  }
  return failed;
}

// ---------- power and session ----------

const systemEvents = (what: string) => launch("osascript", ["-e", `tell application "System Events" to ${what}`]);

export function power(kind: "sleep" | "restart" | "shutdown" | "logoff"): void {
  if (IS_MAC) {
    if (kind === "sleep") return launch("pmset", ["sleepnow"]);
    return systemEvents({ restart: "restart", shutdown: "shut down", logoff: "log out" }[kind]);
  }
  switch (kind) {
    case "sleep":
      return launch("systemctl", ["suspend"]);
    case "restart":
      return launch("systemctl", ["reboot"]);
    case "shutdown":
      return launch("systemctl", ["poweroff"]);
    case "logoff":
      return launch("loginctl", process.env.XDG_SESSION_ID ? ["terminate-session", process.env.XDG_SESSION_ID] : ["terminate-user", String(process.getuid?.())]);
  }
}

/** Linux only: macOS locks with its own shortcut (⌃⌘Q), sent by quickactions.ts. */
export const lockSession = () => launch("loginctl", ["lock-session"]);

/** A command written by the user, in their own shell (so with their PATH). */
export const shell = (command: string) => launch(process.env.SHELL || "/bin/sh", ["-lc", command]);

// ---------- alarm sound ----------

export function playAlarm(): ChildProcess {
  const [player, sound] = IS_MAC ? ["afplay", "/System/Library/Sounds/Sosumi.aiff"] : ["paplay", "/usr/share/sounds/freedesktop/stereo/alarm-clock-elapsed.oga"];
  return spawn("/bin/sh", ["-c", 'end=$(($(date +%s) + 20)); while [ "$(date +%s)" -lt "$end" ]; do "$0" "$1" || sleep 1; done', player, sound], { stdio: "ignore" });
}

// ---------- start with the session ----------

const LAUNCH_AGENT = join(homedir(), "Library", "LaunchAgents", "dev.lyrad.dualo.plist");
const DESKTOP_ENTRY = join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "autostart", "dualo.desktop");
const entry = IS_MAC ? LAUNCH_AGENT : DESKTOP_ENTRY;

export const autostartEnabled = () => existsSync(entry);

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** Quoting of the Exec key (freedesktop.org Desktop Entry): quotes, then % doubled. */
const exec = (s: string) => `"${s.replace(/(["`$\\])/g, "\\$1").replace(/\\/g, "\\\\")}"`.replace(/%/g, "%%");

export function setAutostart(command: string[] | null): void {
  if (!command) return rmSync(entry, { force: true });
  mkdirSync(dirname(entry), { recursive: true });
  writeFileSync(
    entry,
    IS_MAC
      ? `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>dev.lyrad.dualo</string>
  <key>ProgramArguments</key><array>${command.map((c) => `<string>${xml(c)}</string>`).join("")}</array>
  <key>RunAtLoad</key><true/>
</dict></plist>
`
      : `[Desktop Entry]\nType=Application\nName=Dualo\nExec=${command.map(exec).join(" ")}\nTerminal=false\n`,
  );
}

// ---------- folders and network ----------

/** The user's folders under Linux, whose names follow the language (~/Images, ~/Pictures…). */
export function linuxFolder(kind: "VIDEOS" | "PICTURES" | "DOCUMENTS" | "DOWNLOAD" | "DESKTOP", fallback: string): string {
  try {
    const conf = readFileSync(join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "user-dirs.dirs"), "utf8");
    const m = new RegExp(`^XDG_${kind}_DIR="(.+)"`, "m").exec(conf);
    // A folder set to the home directory itself means "none": never share the whole home.
    const dir = m?.[1].replace(/^\$HOME/, homedir()).replace(/\/+$/, "");
    if (dir && dir !== homedir()) return dir;
  } catch {
    /* no such file: usual English names */
  }
  return join(homedir(), fallback);
}

/** The network interface that leads to the router (en0, wlan0…). */
export async function routedInterface(): Promise<string> {
  if (IS_MAC) return /interface: (\S+)/.exec(await read("route", ["-n", "get", "default"]))?.[1] ?? "";
  return /\bdev (\S+)/.exec(await read("ip", ["-4", "route", "show", "default"]))?.[1] ?? "";
}

// ---------- what is playing, volume ----------

export type Playing = { volume: number; muted: boolean; playing: boolean; app: string; title: string; artist: string; album: string; position: number; duration: number; canSeek: boolean; thumb: string };

const SEP = "\x1f";
const seconds = (v: string, unit: number) => Math.round((Number(v.replace(",", ".")) / unit || 0) * 10) / 10;

/** The Mac player to talk to: Spotify or Music, only if already open (asking would open it). */
async function macPlayer(): Promise<"Spotify" | "Music" | null> {
  for (const app of ["Spotify", "Music"] as const) {
    if (!(await read("pgrep", ["-x", app]))) continue;
    if ((await read("osascript", ["-e", `tell application "${app}" to player state as string`])) !== "stopped") return app;
  }
  return null;
}

export async function playing(thumbFile: string): Promise<Playing> {
  const out: Playing = { volume: 0, muted: false, playing: false, app: "", title: "", artist: "", album: "", position: 0, duration: 0, canSeek: false, thumb: "" };
  if (IS_MAC) {
    const [vol = "", muted = ""] = (await read("osascript", ["-e", "set s to get volume settings", "-e", '((output volume of s) as string) & "," & ((output muted of s) as string)'])).split(",");
    out.volume = Number(vol) || 0; // "missing value" on screens that set their own volume
    out.muted = muted === "true";
    const app = await macPlayer();
    if (!app) return out;
    const s = `(ASCII character 31)`;
    const r = await read("osascript", [
      "-e",
      `tell application "${app}" to (player state as string) & ${s} & (name of current track) & ${s} & (artist of current track) & ${s} & (album of current track) & ${s} & (player position as string) & ${s} & (duration of current track as string)`,
    ]);
    const [state, title, artist, album, position, duration] = r.split(SEP);
    if (duration === undefined) return out;
    return { ...out, app, playing: state === "playing", title, artist, album, position: seconds(position, 1), duration: seconds(duration, app === "Spotify" ? 1000 : 1), canSeek: true };
  }
  const [vol, mute, meta] = await Promise.all([
    read("pactl", ["get-sink-volume", "@DEFAULT_SINK@"]),
    read("pactl", ["get-sink-mute", "@DEFAULT_SINK@"]),
    read("playerctl", ["metadata", "--format", ["status", "playerName", "title", "artist", "album", "position", "mpris:length", "mpris:artUrl"].map((k) => `{{${k}}}`).join(SEP)]),
  ]);
  out.volume = Math.min(100, Number(/(\d+)%/.exec(vol)?.[1]) || 0);
  out.muted = /yes/.test(mute);
  const [state, app, title, artist, album, position, duration, art] = meta.split(SEP);
  if (duration === undefined) return out;
  if (art?.startsWith("file://")) {
    try {
      copyFileSync(fileURLToPath(art), thumbFile);
      out.thumb = `${app}|${title}|${artist}`;
    } catch {
      /* no cover then */
    }
  }
  return { ...out, app, playing: state === "Playing", title, artist, album, position: seconds(position, 1e6), duration: seconds(duration, 1e6), canSeek: Number(duration) > 0 };
}

/** Play, pause… False when no player answered (macOS: the media keys take over). */
export async function control(action: "playpause" | "next" | "prev" | "stop" | "seek", value = 0): Promise<boolean> {
  if (IS_MAC) {
    const app = await macPlayer();
    if (!app) return false;
    const say = { playpause: "playpause", next: "next track", prev: "previous track", stop: "pause", seek: `set player position to ${Math.max(0, value).toFixed(1)}` }[action];
    await read("osascript", ["-e", `tell application "${app}" to ${say}`]);
    return true;
  }
  await read("playerctl", action === "seek" ? ["position", Math.max(0, value).toFixed(1)] : [{ playpause: "play-pause", next: "next", prev: "previous", stop: "stop" }[action]]);
  return true;
}

export async function setVolume(percent: number): Promise<void> {
  if (IS_MAC) return void (await read("osascript", ["-e", `set volume output volume ${percent} without output muted`]));
  await read("pactl", ["set-sink-volume", "@DEFAULT_SINK@", `${percent}%`]);
  await read("pactl", ["set-sink-mute", "@DEFAULT_SINK@", "0"]);
}

export async function toggleMute(muted: boolean): Promise<void> {
  if (IS_MAC) await read("osascript", ["-e", `set volume ${muted ? "without" : "with"} output muted`]);
  else await read("pactl", ["set-sink-mute", "@DEFAULT_SINK@", "toggle"]);
}
