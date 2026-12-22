import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, readdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { join } from "node:path";
import { CONFIG_DIR } from "./config.ts";
import { AGENT_DIR, IS_MAC, IS_WIN } from "./platform.ts";
import * as unix from "./unix.ts";

export { AGENT_DIR };
const MAIN = join(AGENT_DIR, "src", "main.ts");
/** Set by the desktop app (Tauri): start the app itself with the session, not the bare agent. */
const APP_EXE = process.env.DUALO_APP_EXE;

export function openInBrowser(url: string): void {
  if (!IS_WIN) return unix.open(url);
  spawn("cmd", ["/c", "start", "", url], { windowsHide: true, detached: true, stdio: "ignore" }).unref();
}

// ---------- start with Windows ----------
// Through the registry "Run" list (HKCU), like OneDrive or Teams: Windows runs it reliably at
// login, unlike a script in the Startup folder (seen skipped on this PC).

const RUN_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const startupDir = join(
  process.env.APPDATA ?? join(homedir(), "AppData", "Roaming"),
  "Microsoft", "Windows", "Start Menu", "Programs", "Startup",
);
/** The old way (Startup folder script): removed when found. */
const legacyStartupFile = join(startupDir, "Dualo.vbs");
/** From the sources (no app): a hidden launcher, so no console window opens at login. */
const sourceLauncher = join(CONFIG_DIR, "demarrer-dualo.vbs");

function reg(args: string[]): boolean {
  return spawnSync("reg", args, { windowsHide: true, stdio: "ignore" }).status === 0;
}

export function autostartEnabled(): boolean {
  if (!IS_WIN) return unix.autostartEnabled();
  return reg(["query", RUN_KEY, "/v", "Dualo"]) || existsSync(legacyStartupFile);
}

export function setAutostart(on: boolean): void {
  if (!IS_WIN) return unix.setAutostart(on ? (APP_EXE ? [APP_EXE, "--hidden"] : [process.execPath, MAIN, "--autostart"]) : null);
  if (existsSync(legacyStartupFile)) unlinkSync(legacyStartupFile);
  if (!on) {
    reg(["delete", RUN_KEY, "/v", "Dualo", "/f"]);
    return;
  }
  let command: string;
  if (APP_EXE) {
    command = `"${APP_EXE}" --hidden`;
  } else {
    const q = (s: string) => `""${s}""`;
    writeFileSync(
      sourceLauncher,
      ["' Lance Dualo (depuis les sources) sans fenêtre.", 'Set sh = CreateObject("WScript.Shell")', `sh.Run "${q(process.execPath)} ${q(MAIN)} --autostart", 0, False`, ""].join("\r\n"),
      "latin1",
    );
    command = `wscript.exe "${sourceLauncher}"`;
  }
  reg(["add", RUN_KEY, "/v", "Dualo", "/t", "REG_SZ", "/d", command, "/f"]);
}

// ---------- folder picker for the settings page (PC only) ----------

export type Dir = { name: string; path: string };

export function listDrives(): Dir[] {
  const out: Dir[] = [];
  if (!IS_WIN) {
    out.push({ name: "Dossier personnel", path: homedir() }, { name: "/", path: "/" });
    // Disks and USB sticks.
    const user = userInfo().username;
    for (const dir of IS_MAC ? ["/Volumes"] : [`/media/${user}`, `/run/media/${user}`, "/mnt"]) {
      if (existsSync(dir)) out.push(...listSubdirs(dir));
    }
    return out;
  }
  for (let c = 67; c <= 90; c++) {
    const p = `${String.fromCharCode(c)}:\\`;
    if (existsSync(p)) out.push({ name: p, path: p });
  }
  return out;
}

export function listSubdirs(path: string): Dir[] {
  return readdirSync(path, { withFileTypes: true })
    .filter((d) => {
      if (/^(\$|\.)|^(System Volume Information|Recovery|PerfLogs|Config\.Msi)$/i.test(d.name)) return false;
      if (d.isDirectory()) return true;
      if (!d.isSymbolicLink()) return false;
      try {
        return statSync(join(path, d.name)).isDirectory();
      } catch {
        return false;
      }
    })
    .map((d) => ({ name: d.name, path: join(path, d.name) }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" }));
}

// ---------- tray icon (PowerShell NotifyIcon, no native module needed) ----------

let tray: ChildProcess | null = null;

export function startTray(port: number, firstRun: boolean): void {
  const script = join(AGENT_DIR, "tray", "tray.ps1");
  const icon = join(AGENT_DIR, "tray", "dualo.ico");
  if (!IS_WIN || !existsSync(script) || !existsSync(icon)) return;
  tray = spawn(
    "powershell.exe",
    [
      "-NoProfile", "-ExecutionPolicy", "Bypass", "-STA", "-WindowStyle", "Hidden", "-File", script,
      "-Port", String(port), "-IconPath", icon, "-ParentPid", String(process.pid),
      ...(firstRun ? ["-Welcome"] : []),
    ],
    { windowsHide: true, stdio: "ignore" },
  );
  tray.on("error", () => (tray = null));
}

export function stopTray(): void {
  tray?.kill();
  tray = null;
}
