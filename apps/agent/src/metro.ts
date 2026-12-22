import { spawn, type ChildProcess } from "node:child_process";
import { createWriteStream, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { CACHE_DIR } from "./config.ts";
import { IS_WIN } from "./platform.ts";
import { AGENT_DIR } from "./system.ts";

/**
 * V1 of the iPhone app runs inside Expo Go, which loads the app from a dev server
 * (Metro) on this PC. The agent starts it, so there is nothing to launch by hand.
 */

export const METRO_PORT = Number(process.env.DUALO_METRO_PORT) || 8081;
// The installed Windows app points this at the project's mobile/ folder.
const MOBILE_DIR = process.env.DUALO_MOBILE_DIR || resolve(AGENT_DIR, "..", "mobile");
const CLI = join(MOBILE_DIR, "node_modules", "expo", "bin", "cli");

let proc: ChildProcess | null = null;
let state: "off" | "starting" | "ready" | "failed" | "missing" = existsSync(CLI) ? "off" : "missing";

export function metroState() {
  return { state, port: METRO_PORT };
}

/** The address Expo Go is told to load the app from (the PC's address on the Wi-Fi). */
let host: string | undefined;
export function metroHost(): string | undefined {
  return host;
}

export function startMetro(hostIp: string | undefined): void {
  if (state === "missing" || proc) return;
  state = "starting";
  host = hostIp;
  const log = createWriteStream(join(CACHE_DIR, "metro.log"), { flags: "w" });
  proc = spawn(process.execPath, [CLI, "start", "--lan", "--port", String(METRO_PORT)], {
    cwd: MOBILE_DIR,
    windowsHide: true,
    env: {
      ...process.env,
      CI: "1", // non-interactive
      EXPO_NO_TELEMETRY: "1",
      ...(hostIp ? { REACT_NATIVE_PACKAGER_HOSTNAME: hostIp } : {}),
    },
  });
  const onData = (d: Buffer) => {
    log.write(d);
    if (state === "starting" && /Waiting on|Metro waiting|Logs for your project/i.test(d.toString())) {
      state = "ready";
      warmUp();
    }
  };
  proc.stdout?.on("data", onData);
  proc.stderr?.on("data", onData);
  proc.on("exit", (code) => {
    proc = null;
    state = code === 0 ? "off" : "failed";
    log.end();
  });
  proc.on("error", () => {
    proc = null;
    state = "failed";
  });
}

/**
 * Build the app once, right after Metro starts, so the phone doesn't wait for it: a cold build
 * can take minutes, longer than Expo Go is willing to wait.
 */
function warmUp(): void {
  const query = "dev=true&hot=false&lazy=true&transform.engine=hermes&transform.bytecode=1&transform.routerRoot=src%2Fapp&unstable_transformProfile=hermes-stable";
  void (async () => {
    for (const platform of ["ios", "android"]) {
      try {
        const r = await fetch(`http://127.0.0.1:${METRO_PORT}/node_modules/expo-router/entry.bundle?platform=${platform}&${query}`, {
          signal: AbortSignal.timeout(10 * 60_000),
        });
        await r.arrayBuffer();
      } catch {
        // Metro stopped or restarted meanwhile: the phone's own request will build it.
      }
    }
  })();
}

export function stopMetro(): void {
  if (!proc?.pid) return;
  // Metro spawns workers: kill the whole tree.
  if (IS_WIN) spawn("taskkill", ["/pid", String(proc.pid), "/t", "/f"], { windowsHide: true, stdio: "ignore" });
  else proc.kill(); // Metro stops its own workers
  proc = null;
  state = "off";
}

/** Link that opens the app in Expo Go, on its pairing screen with this PC's address and code. */
export function expoLink(ip: string, agentPort: number, code: string): string {
  return `exp://${ip}:${METRO_PORT}/--/pair?host=${encodeURIComponent(`${ip}:${agentPort}`)}&code=${code}`;
}
