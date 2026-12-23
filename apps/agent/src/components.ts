import { spawn } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { createZstdDecompress } from "node:zlib";
import { refreshAndroid, shutAndroid } from "./android.ts";
import { ensureReceiver, pauseReceiver, RECEIVER, refreshReceiver } from "./airplay.ts";
import { CACHE_DIR, loadConfig, saveConfig } from "./config.ts";
import { firewallMissing, firewallScript } from "./firewall.ts";
import { HttpError } from "./http.ts";
import { forgetFfmpeg, stopAllTranscodes } from "./media.ts";
import { AGENT_DIR, COMPONENTS_DIR, features, IS_WIN, onPath, refreshPrograms } from "./platform.ts";
import { forgetEncoder, turnOffVirtualScreen } from "./remote.ts";
import { restartTunnel } from "./tunnel.ts";
import { startWebcam, stopWebcam, webcamInstallScript, webcamRemoveScript, webcamStatus } from "./webcam.ts";

/**
 * "Prépare ton PC" (Windows): the parts of Dualo the user chooses.
 * - ffmpeg, cloudflared, UxPlay and scrcpy are shipped compressed (<app>/packages/*.tar.zst) and unpacked
 *   in <app>\components when chosen, unless the PC already has them.
 * - The firewall rules, the webcam and the virtual screen need an administrator: everything that
 *   was ticked is done by one elevated PowerShell, so Windows asks once.
 */

export type ComponentId = "firewall" | "ffmpeg" | "webcam" | "screen" | "uxplay" | "scrcpy" | "cloudflared";
/** installed: by Dualo; present: found on the PC, Dualo uses it; absent; unavailable: impossible here. */
export type Component = { id: ComponentId; state: "installed" | "present" | "absent" | "unavailable"; detail: string; size: number; admin: boolean; removable: boolean };

type Archive = { sha256: string; size: number };
const SHIPPED = join(AGENT_DIR, "..", "packages");
const ARCHIVED = ["ffmpeg", "uxplay", "scrcpy", "cloudflared"] as const;
type ArchiveId = (typeof ARCHIVED)[number];
const isArchive = (id: string): id is ArchiveId => (ARCHIVED as readonly string[]).includes(id);
const IDS: ComponentId[] = ["firewall", "ffmpeg", "webcam", "screen", "uxplay", "scrcpy", "cloudflared"];

let manifest: Partial<Record<ArchiveId, Archive>> = {};
try {
  manifest = JSON.parse(readFileSync(join(SHIPPED, "components.json"), "utf8"));
} catch {
  /* running from the sources, or macOS / Linux: the programs are ready to use next to the app */
}

/** Show the page before anything else? Only in the installed Windows app, until it was answered. */
export const setupNeeded = () => IS_WIN && Object.keys(manifest).length > 0 && !loadConfig().setup;

// ---------- what the PC already has ----------

/** Run a program; its exit code and everything it prints. */
function run(file: string, args: string[], timeout = 60_000, env = process.env): Promise<{ code: number; out: string }> {
  return new Promise((done) => {
    const p = spawn(file, args, { windowsHide: true, env, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    const timer = setTimeout(() => p.kill(), timeout);
    const end = (code: number) => (clearTimeout(timer), done({ code, out }));
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("error", () => end(-1));
    p.on("close", (code) => end(code ?? -1));
  });
}

type Found = { ok: boolean; detail: string };
const NONE: Found = { ok: false, detail: "" };

async function findFfmpeg(): Promise<Found> {
  const [ffmpeg, ffprobe] = [onPath("ffmpeg"), onPath("ffprobe")];
  if (!ffmpeg) return NONE;
  const [enc, dev] = await Promise.all([run(ffmpeg, ["-encoders"]), run(ffmpeg, ["-hide_banner", "-devices"])]);
  const version = /ffmpeg version (\d+(?:\.\d+)*)/.exec(enc.out)?.[1] ?? "";
  if (ffprobe && enc.out.includes("libx264") && dev.out.includes("gdigrab")) return { ok: true, detail: `Version ${version} · ${dirname(ffmpeg)}` };
  return { ok: false, detail: "Un ffmpeg est déjà sur ce PC, mais il ne sait pas filmer l'écran ou encoder la vidéo pour Dualo." };
}

function findCloudflared(): Found {
  // Any version does. It is not run: the first start after a boot can take 20 s (antivirus).
  const file = onPath("cloudflared");
  return file ? { ok: true, detail: dirname(file) } : NONE;
}

/** The PC's own UxPlay must know -vrtp, and announce itself without Apple's Bonjour service. */
async function findUxplay(): Promise<Found> {
  if (RECEIVER.startsWith(COMPONENTS_DIR) || !existsSync(RECEIVER)) return NONE;
  const dir = dirname(RECEIVER);
  const r = await run(RECEIVER, ["-h"], 60_000, { ...process.env, PATH: `${dir};${process.env.PATH ?? ""}` });
  if (!r.out.includes("-vrtp")) return { ok: false, detail: "Un UxPlay est déjà sur ce PC, mais il ne convient pas à Dualo." };
  if (!readFileSync(RECEIVER).includes("dnssd_mdnsd")) return { ok: false, detail: "Un UxPlay est déjà sur ce PC, mais il dépend d'un autre logiciel (Bonjour)." };
  return { ok: true, detail: `Version ${/UxPlay\s+v?(\d[\d.]*)/i.exec(r.out)?.[1] ?? ""} · ${dir}` };
}

const PS = ["-NoProfile", "-NonInteractive", "-Command"];
async function findVirtualScreen(): Promise<Found> {
  const r = await run("powershell.exe", [...PS, "Get-PnpDevice -Class Display -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.HardwareID -contains 'Root\\MttVDD' } | ForEach-Object { 'VDD ' + $_.Status }"], 60_000);
  return { ok: /VDD OK/.test(r.out), detail: /VDD OK/.test(r.out) ? "Virtual Display Driver" : "" };
}

const stampOf = (id: ArchiveId) => join(COMPONENTS_DIR, id, ".dualo");
function unpackedVersion(id: ArchiveId): string {
  try {
    return readFileSync(stampOf(id), "utf8");
  } catch {
    return "";
  }
}

export async function listComponents(): Promise<Component[]> {
  if (!IS_WIN) return [];
  const mine = new Set(loadConfig().setup?.components ?? []);
  const finders: Record<ArchiveId, () => Found | Promise<Found>> = { ffmpeg: findFfmpeg, uxplay: findUxplay, scrcpy: () => NONE, cloudflared: findCloudflared };
  const archive = async (id: ArchiveId): Promise<Component> => {
    const base = { id, size: manifest[id]?.size ?? 0, admin: false };
    if (unpackedVersion(id)) return { ...base, state: "installed", detail: "", removable: true };
    const f = await finders[id]();
    return { ...base, state: f.ok ? "present" : manifest[id] ? "absent" : "unavailable", detail: f.detail || (manifest[id] ? "" : "Absent de cette copie de Dualo."), removable: false };
  };
  const [ffmpeg, uxplay, scrcpy, cloudflared, missing, vdd] = await Promise.all([archive("ffmpeg"), archive("uxplay"), archive("scrcpy"), archive("cloudflared"), firewallMissing(true), findVirtualScreen()]);
  const cam = webcamStatus();
  return [
    { id: "firewall", state: missing.length ? "absent" : "installed", detail: "", size: 0, admin: true, removable: false },
    ffmpeg,
    { id: "webcam", state: !cam.available ? "unavailable" : cam.installed ? "installed" : "absent", detail: cam.available ? "" : "Demande Windows 11.", size: 0, admin: true, removable: cam.installed },
    // Another program may rely on this well-known driver: only remove the one we installed.
    { id: "screen", state: vdd.ok ? (mine.has("screen") ? "installed" : "present") : "absent", detail: mine.has("screen") ? "" : vdd.detail, size: 0, admin: true, removable: vdd.ok && mine.has("screen") },
    uxplay,
    scrcpy,
    cloudflared,
  ];
}

// ---------- unpack / remove (no administrator needed) ----------

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A program that was just stopped (or an antivirus) can hold its files for a moment. */
async function insist(what: () => void): Promise<void> {
  for (let i = 0; ; i++) {
    try {
      return what();
    } catch (e) {
      if (i === 9) throw e;
      await wait(500);
    }
  }
}

async function release(id: ArchiveId): Promise<void> {
  if (id === "ffmpeg") stopAllTranscodes();
  if (id === "uxplay") await pauseReceiver();
  if (id === "scrcpy") await shutAndroid();
  if (id === "cloudflared") restartTunnel(false);
}

/** Use the programs that are there now, without restarting Dualo. */
function reload(): void {
  refreshPrograms();
  refreshReceiver();
  refreshAndroid();
  forgetFfmpeg();
  forgetEncoder();
  ensureReceiver();
  restartTunnel(true);
}

async function unpack(id: ArchiveId): Promise<void> {
  const from = join(SHIPPED, `${id}.tar.zst`);
  const to = join(COMPONENTS_DIR, id);
  const tmp = `${to}.tmp`;
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  // Windows' own tar (since Windows 10 1803).
  const tar = spawn(join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe"), ["-xf", "-", "-C", tmp], { windowsHide: true, stdio: ["pipe", "ignore", "pipe"] });
  let err = "";
  tar.stderr.on("data", (d) => (err += d));
  const ended = new Promise<number>((done) => {
    tar.on("error", (e) => ((err = e.message), done(-1)));
    tar.on("close", (code) => done(code ?? -1));
  });
  try {
    await pipeline(createReadStream(from), createZstdDecompress(), tar.stdin);
  } catch (e) {
    err ||= (e as Error).message;
    tar.kill();
  }
  if ((await ended) !== 0) {
    rmSync(tmp, { recursive: true, force: true });
    throw new Error(/space|espace|ENOSPC/i.test(err) ? "Il n'y a plus assez de place sur le disque." : `Décompression impossible (${err.trim().slice(0, 120)}).`);
  }
  writeFileSync(join(tmp, ".dualo"), manifest[id]!.sha256);
  await release(id);
  await insist(() => rmSync(to, { recursive: true, force: true }));
  await insist(() => renameSync(tmp, to));
}

/** After an update of Dualo: bring the chosen programs to the version shipped with it. */
export async function updateComponents(): Promise<void> {
  for (const id of loadConfig().setup?.components ?? []) {
    if (!isArchive(id) || !manifest[id] || unpackedVersion(id) === manifest[id].sha256) continue;
    try {
      await unpack(id);
      reload();
      console.log(`[composants] ${id} mis à jour`);
    } catch (e) {
      console.warn(`[composants] ${id} : ${(e as Error).message}`);
    }
  }
}

// ---------- the steps that need an administrator ----------

const RESULTS = join(CACHE_DIR, "setup-result.txt");
const q = (s: string) => s.replace(/'/g, "''");

/** Each step reports "id=ok" or "id=error …"; a failing step doesn't stop the next ones. */
const step = (id: string, body: string) => `try {
${body}
'${id}=ok' | Add-Content -LiteralPath '${q(RESULTS)}' -Encoding UTF8
} catch { "${id}=error $($_.Exception.Message -replace '\\s+', ' ')" | Add-Content -LiteralPath '${q(RESULTS)}' -Encoding UTF8 }`;

function screenScript(): string {
  const tray = join(AGENT_DIR, "tray");
  const src = [join(AGENT_DIR, "..", "vdd"), join(AGENT_DIR, "..", "..", "tools", "windows", "virtual-display")].find((d) => existsSync(join(d, "MttVDD.inf"))) ?? "";
  const call = (script: string) =>
    `& powershell.exe -NoProfile -ExecutionPolicy Bypass -File '${q(join(tray, script))}' -Source '${q(src)}' -Log '${q(join(CACHE_DIR, script.replace(".ps1", ".log")))}' | Out-Null`;
  return `function Test-Vdd { [bool](Get-PnpDevice -Class Display -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.HardwareID -contains 'Root\\MttVDD' -and $_.Status -eq 'OK' }) }
if (-not (Test-Path -LiteralPath '${q(join(src, "MttVDD.inf"))}')) { throw 'pilote absent de cette copie de Dualo' }
${call("install-vdd.ps1")}
if (-not (Test-Vdd)) { ${call("repair-vdd.ps1")} }
if (-not (Test-Vdd)) { throw 'Windows a refusé le pilote' }`;
}

const REMOVE_SCREEN = `Get-PnpDevice -Class Display -ErrorAction SilentlyContinue | Where-Object { $_.HardwareID -contains 'Root\\MttVDD' } | ForEach-Object {
  $inf = (Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName 'DEVPKEY_Device_DriverInfPath' -ErrorAction SilentlyContinue).Data
  & pnputil.exe /remove-device "$($_.InstanceId)" | Out-Null
  if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne 3010) { throw "pnputil : code $LASTEXITCODE" }
  if ($inf -like 'oem*.inf') { & pnputil.exe /delete-driver $inf | Out-Null }
}`;

/** Runs the steps with one Windows confirmation. Returns, for each id, "" or what went wrong. */
async function elevated(steps: [string, string][]): Promise<Record<string, string>> {
  rmSync(RESULTS, { force: true });
  // A file, not -EncodedCommand: all the steps together would be too long for a command line.
  const script = join(CACHE_DIR, "setup.ps1");
  writeFileSync(script, `\ufeff${steps.map(([id, body]) => step(id, body)).join("\n")}\n`);
  const r = await run("powershell.exe", [...PS, `try { $p = Start-Process powershell.exe -Verb RunAs -WindowStyle Hidden -PassThru -Wait -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File "${q(script)}"'; exit $p.ExitCode } catch { exit 5 }`], 300_000);
  let lines: string[] = [];
  try {
    lines = readFileSync(RESULTS, "utf8").replace(/\ufeff/g, "").split(/\r?\n/);
  } catch {
    /* refused: nothing ran */
  }
  rmSync(script, { force: true });
  return Object.fromEntries(
    steps.map(([id]) => {
      const line = lines.find((l) => l.startsWith(`${id}=`));
      if (line === `${id}=ok`) return [id, ""];
      return [id, line ? line.slice(id.length + 7) : r.code === 5 ? "Windows n'a pas eu ton accord." : "Windows a interrompu l'installation."];
    }),
  );
}

// ---------- the job started from the page ----------

type Job = { running: boolean; doing: ComponentId[]; results: Partial<Record<ComponentId, string>> };
let job: Job = { running: false, doing: [], results: {} };
export const setupJob = () => job;

const known = (ids: unknown): ComponentId[] => IDS.filter((id) => Array.isArray(ids) && ids.includes(id));

function remember(change: (chosen: Set<string>) => void): void {
  const cfg = loadConfig();
  const chosen = new Set(cfg.setup?.components ?? []);
  change(chosen);
  cfg.setup = { components: [...chosen] };
  saveConfig(cfg);
}

function start(work: (j: Job) => Promise<void>): void {
  if (job.running) throw new HttpError(409, "Une installation est déjà en cours");
  const j: Job = (job = { running: true, doing: [], results: {} });
  void work(j)
    .catch((e) => console.error(`[composants] ${(e as Error).message}`))
    .finally(() => {
      j.doing = [];
      j.running = false;
    });
}

/** Install what was ticked. An empty choice only says "seen": the page is not shown again. */
export function installComponents(ids: unknown): void {
  if (!IS_WIN) throw new HttpError(400, "Rien à installer sur ce système");
  const list = known(ids);
  start(async (j) => {
    remember(() => {});
    if (!list.length) return;
    const wasOpen = (list.includes("uxplay") || list.includes("scrcpy")) && !list.includes("firewall") && !(await firewallMissing(true)).length;
    j.doing = list.filter(isArchive);
    await Promise.all(
      list.filter(isArchive).map(async (id) => {
        try {
          if (!manifest[id]) throw new Error("Absent de cette copie de Dualo.");
          await unpack(id);
          remember((c) => c.add(id));
          j.results[id] = "";
        } catch (e) {
          j.results[id] = (e as Error).message;
        }
        j.doing = j.doing.filter((x) => x !== id);
      }),
    );
    if (list.some(isArchive)) reload();

    const steps: [ComponentId, string][] = [];
    // A receiver was just added to a PC whose rules were complete: it needs its own rule.
    if (list.includes("firewall") || wasOpen) steps.push(["firewall", firewallScript()]);
    if (list.includes("webcam") && features.webcam) steps.push(["webcam", webcamInstallScript()]);
    if (list.includes("screen")) steps.push(["screen", screenScript()]);
    if (!steps.length) return;
    j.doing = steps.map(([id]) => id);
    if (list.includes("webcam")) stopWebcam();
    const r = await elevated(steps);
    for (const [id] of steps) j.results[id] = r[id];
    startWebcam();
    if (r.screen === "") {
      remember((c) => c.add("screen"));
      await turnOffVirtualScreen();
    }
    await firewallMissing(true);
  });
}

export function removeComponent(id: unknown): void {
  const [what] = known([id]);
  if (!what || what === "firewall") throw new HttpError(400, "Composant inconnu");
  start(async (j) => {
    j.doing = [what];
    try {
      if (isArchive(what)) {
        await release(what);
        await insist(() => rmSync(join(COMPONENTS_DIR, what), { recursive: true, force: true }));
        reload();
        j.results[what] = "";
      } else {
        if (what === "screen" && !loadConfig().setup?.components.includes("screen")) throw new Error("Ce pilote n'a pas été installé par Dualo.");
        if (what === "webcam") stopWebcam();
        j.results[what] = (await elevated([[what, what === "webcam" ? webcamRemoveScript() : REMOVE_SCREEN]]))[what];
        if (what === "webcam") startWebcam();
      }
      if (!j.results[what]) remember((c) => c.delete(what));
    } catch (e) {
      j.results[what] = (e as Error).message;
    }
  });
}

/** Leftovers of an interrupted unpacking. */
export function cleanComponents(): void {
  if (!IS_WIN || !existsSync(COMPONENTS_DIR)) return;
  for (const n of readdirSync(COMPONENTS_DIR)) if (n.endsWith(".tmp")) rmSync(join(COMPONENTS_DIR, n), { recursive: true, force: true });
}
