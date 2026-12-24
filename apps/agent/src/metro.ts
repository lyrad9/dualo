import { spawn, type ChildProcess } from "node:child_process";
import { createWriteStream, existsSync } from "node:fs";
import { connect, createServer, type Server } from "node:net";
import { join, resolve } from "node:path";
import { CACHE_DIR } from "./config.ts";
import { listDevices } from "./devices.ts";
import { IS_WIN } from "./platform.ts";
import { AGENT_DIR } from "./system.ts";

/**
 * V1 of the phone app runs inside Expo Go, which loads the app from a dev server (Metro) on this
 * PC. Metro takes 100 MB at rest and several times more while it builds, so it only runs while
 * a phone uses it: the agent keeps its door (METRO_PORT) open and starts Metro behind it at the
 * first knock. It stops once nobody has been connected for a while.
 */

export const METRO_PORT = Number(process.env.DUALO_METRO_PORT) || 8081;
const INNER_PORT = METRO_PORT + 10_000;
const REST_AFTER = Number(process.env.DUALO_METRO_REST_MS) || 10 * 60_000;
// The installed Windows app points this at the project's mobile/ folder.
const MOBILE_DIR = process.env.DUALO_MOBILE_DIR || resolve(AGENT_DIR, "..", "mobile");
const CLI = join(MOBILE_DIR, "node_modules", "expo", "bin", "cli");

let proc: ChildProcess | null = null;
let state: "off" | "starting" | "ready" | "failed" | "missing" = existsSync(CLI) ? "off" : "missing";
let gate: Server | null = null;

/** Asleep is "ready" for the page: Metro wakes up when the phone knocks. */
export function metroState() {
  return { state: state === "off" && gate?.listening ? ("ready" as const) : state, port: METRO_PORT };
}

/** The address Expo Go is told to load the app from (the PC's address on the Wi-Fi). */
let host: string | undefined;

export function setMetroHost(ip: string | undefined): void {
  if (!ip || ip === host) return;
  console.log(`[metro] adresse du PC : ${host ?? "aucune"} → ${ip}`);
  host = ip;
  // Metro writes this address in what it sends: a running one must start again.
  if (proc) stopMetro();
}

// ---------- the door ----------

let guests = 0;
let restTimer: NodeJS.Timeout | null = null;

function restLater(): void {
  if (restTimer) clearTimeout(restTimer);
  restTimer = setTimeout(() => {
    if (!guests) stopMetro();
  }, REST_AFTER);
  restTimer.unref();
}

export function openMetroGate(hostIp: string | undefined): void {
  if (state === "missing" || gate) return;
  host = hostIp;
  gate = createServer({ pauseOnConnect: true }, (phone) => {
    guests++;
    phone.on("error", () => {});
    phone.once("close", () => {
      guests--;
      restLater();
    });
    void awake().then((ok) => {
      if (!ok || phone.destroyed) return void phone.destroy();
      const metro = connect(INNER_PORT, "127.0.0.1");
      metro.on("error", () => phone.destroy());
      metro.once("close", () => phone.destroy());
      phone.once("close", () => metro.destroy());
      phone.pipe(metro).pipe(phone);
    });
  });
  gate.on("error", (e) => {
    console.warn(`[metro] port ${METRO_PORT} : ${e.message}`);
    gate = null;
    state = "failed";
  });
  gate.listen(METRO_PORT, "0.0.0.0");
}

/** Metro is running, or has just been started; false if it could not. */
async function awake(): Promise<boolean> {
  startMetro();
  for (let i = 0; i < 900 && state === "starting"; i++) await new Promise((r) => setTimeout(r, 100));
  return state === "ready";
}

/** Someone is looking at the pairing code: have the app ready before the phone asks for it. */
export function prepareMetro(): void {
  if (!gate) return;
  const asleep = !proc;
  restLater();
  void awake().then((ok) => {
    if (ok && asleep) void warmUp();
  });
}

function startMetro(): void {
  if (state === "missing" || proc) return;
  state = "starting";
  const log = createWriteStream(join(CACHE_DIR, "metro.log"), { flags: "w" });
  log.on("error", () => {}); // disk full: no log, but Dualo goes on
  const child = (proc = spawn(process.execPath, [CLI, "start", "--lan", "--port", String(INNER_PORT)], {
    cwd: MOBILE_DIR,
    windowsHide: true,
    env: {
      ...process.env,
      CI: "1", // non-interactive
      EXPO_NO_TELEMETRY: "1",
      // The addresses it gives to the phone go through the door.
      EXPO_PACKAGER_PROXY_URL: `http://${host ?? "127.0.0.1"}:${METRO_PORT}`,
    },
  }));
  const onData = (d: Buffer) => {
    log.write(d);
    if (proc === child && state === "starting" && /Waiting on|Metro waiting|Logs for your project/i.test(d.toString())) state = "ready";
  };
  child.stdout?.on("data", onData);
  child.stderr?.on("data", onData);
  child.on("exit", (code) => {
    log.end();
    if (proc !== child) return; // stopped on purpose
    proc = null;
    state = code === 0 ? "off" : "failed";
  });
  child.on("error", () => {
    if (proc !== child) return;
    proc = null;
    state = "failed";
  });
}

/**
 * Build the app before the phone asks: a cold build can take minutes, longer than Expo Go is
 * willing to wait. Only for the kinds of phones already known here (iPhone when there is none).
 */
async function warmUp(): Promise<void> {
  const query = "dev=true&hot=false&lazy=true&transform.engine=hermes&transform.bytecode=1&transform.routerRoot=src%2Fapp&unstable_transformProfile=hermes-stable";
  const kinds = new Set(listDevices().map((d) => d.kind));
  const platforms = [...(kinds.has("android") ? ["android"] : []), ...(kinds.has("iphone") || kinds.has("ipad") || !kinds.has("android") ? ["ios"] : [])];
  for (const platform of platforms) {
    try {
      const r = await fetch(`http://127.0.0.1:${INNER_PORT}/node_modules/expo-router/entry.bundle?platform=${platform}&${query}`, {
        signal: AbortSignal.timeout(10 * 60_000),
      });
      await r.arrayBuffer();
    } catch {
      // Metro stopped or restarted meanwhile: the phone's own request will build it.
    }
  }
}

export function stopMetro(): void {
  const p = proc;
  proc = null;
  if (state !== "missing") state = "off";
  if (!p?.pid) return;
  // Metro spawns workers: kill the whole tree.
  if (IS_WIN) spawn("taskkill", ["/pid", String(p.pid), "/t", "/f"], { windowsHide: true, stdio: "ignore" });
  else p.kill(); // Metro stops its own workers
}

/** Link that opens the app in Expo Go, on its pairing screen with this PC's address and code. */
export function expoLink(ip: string, agentPort: number, code: string): string {
  return `exp://${ip}:${METRO_PORT}/--/pair?host=${encodeURIComponent(`${ip}:${agentPort}`)}&code=${code}`;
}
