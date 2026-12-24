import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CACHE_DIR } from "./config.ts";
import { installLinuxcam, linuxcamStatus, startLinuxcam, stopLinuxcam } from "./linuxcam.ts";
import { features, IS_LINUX } from "./platform.ts";
import { AGENT_DIR } from "./system.ts";

/**
 * The "Dualo" webcam (Windows 11 virtual camera, tray/webcam, adapted from VCamSample, MIT).
 * - DualoWebcam.dll is the video source. Windows' Frame Server service loads it, so it must live
 *   where every account can read it (C:\ProgramData\Dualo\webcam) and be registered in HKLM:
 *   done once, with one Windows confirmation (UAC), from the PC's Camera page.
 * - dualo-webcam.exe makes the camera appear while it runs; Dualo starts it and keeps it alive.
 * - The source asks Dualo for frames on http://127.0.0.1:4747/api/camera/frame.
 */

const CLSID = "{2374cf84-999f-4c2c-ba3f-b0e5ce90c7c4}";
const SRC_DIR = join(AGENT_DIR, "tray", "webcam");
const SYSTEM_DIR = join(process.env.ProgramData ?? "C:\\ProgramData", "Dualo", "webcam");
const RUNNER = join(SRC_DIR, "dualo-webcam.exe");

let runner: ChildProcess | null = null;
let state: "off" | "starting" | "on" | "error" = "off";
let detail = "";
let retry: NodeJS.Timeout | null = null;

/**
 * Each version of the source gets its own file name (DualoWebcam-<hash>.dll): Windows' camera
 * service keeps the loaded one open, so it can't be replaced in place.
 */
function dllName(): string {
  try {
    const hash = createHash("sha256").update(readFileSync(join(SRC_DIR, "DualoWebcam.dll"))).digest("hex").slice(0, 10);
    return `DualoWebcam-${hash}.dll`;
  } catch {
    return "DualoWebcam.dll";
  }
}

/** Is this version of the video source registered with Windows (HKLM)? */
function registered(): boolean {
  const r = spawnSync("reg", ["query", `HKLM\\Software\\Classes\\CLSID\\${CLSID}\\InprocServer32`], { windowsHide: true, encoding: "utf8" });
  return r.status === 0 && r.stdout.toLowerCase().includes(dllName().toLowerCase());
}

export function webcamStatus() {
  if (IS_LINUX) return linuxcamStatus();
  return { available: features.webcam && existsSync(RUNNER), installed: features.webcam && registered(), state, detail };
}

/** Start the camera (if installed) and keep it running. */
export function startWebcam(): void {
  if (IS_LINUX) return void startLinuxcam();
  if (runner || !features.webcam || !existsSync(RUNNER) || !registered()) return;
  state = "starting";
  const child = spawn(RUNNER, [], { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
  runner = child;
  child.stdout?.on("data", (d: Buffer) => {
    const t = d.toString().trim();
    if (t.startsWith("ok")) {
      state = "on";
      detail = "";
    } else if (t.startsWith("error")) {
      state = "error";
      detail = `Windows refuse de créer la caméra (${t.slice(6)}).`;
    }
  });
  child.on("exit", () => {
    runner = null;
    if (state === "off") return;
    state = "error";
    detail ||= "La caméra s'est arrêtée, nouvel essai…";
    retry = setTimeout(startWebcam, 15_000);
    retry.unref();
  });
}

export function stopWebcam(): void {
  if (IS_LINUX) return stopLinuxcam();
  if (retry) clearTimeout(retry);
  retry = null;
  state = "off";
  // Closing its input makes the runner remove the camera cleanly.
  runner?.stdin?.end();
  runner = null;
}

/** Copy the source to ProgramData and register it (HKLM). PowerShell, to run as administrator. */
export function webcamInstallScript(): string {
  const src = SRC_DIR.replace(/'/g, "''");
  const dst = SYSTEM_DIR.replace(/'/g, "''");
  const name = dllName();
  return `New-Item -ItemType Directory -Force -Path '${dst}' | Out-Null
Copy-Item -LiteralPath '${src}\\DualoWebcam.dll' -Destination '${dst}\\${name}' -Force -ErrorAction Stop
$p = Start-Process regsvr32.exe -ArgumentList '/s', '"${dst}\\${name}"' -Wait -PassThru
if ($p.ExitCode) { throw "regsvr32 : code $($p.ExitCode)" }
# Older versions stay loaded by the camera service until it restarts: restart it, then tidy up.
Restart-Service FrameServer -Force -ErrorAction SilentlyContinue
Get-ChildItem -LiteralPath '${dst}' -Filter 'DualoWebcam*.dll' | Where-Object Name -ne '${name}' | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Force -ErrorAction SilentlyContinue }`;
}

/** The opposite: unregister the source and delete it. */
export function webcamRemoveScript(): string {
  const dst = SYSTEM_DIR.replace(/'/g, "''");
  return `$p = Start-Process regsvr32.exe -ArgumentList '/s', '/u', '"${dst}\\${dllName()}"' -Wait -PassThru
if ($p.ExitCode) { throw "regsvr32 : code $($p.ExitCode)" }
Restart-Service FrameServer -Force -ErrorAction SilentlyContinue
Get-ChildItem -LiteralPath '${dst}' -Filter 'DualoWebcam*.dll' | Remove-Item -Force -ErrorAction SilentlyContinue`;
}

/** One Windows confirmation, from the Camera page. */
export function installWebcam(): Promise<ReturnType<typeof webcamStatus>> {
  if (IS_LINUX) return installLinuxcam();
  if (!features.webcam) return Promise.resolve(webcamStatus());
  const log = join(CACHE_DIR, "webcam-install.log").replace(/'/g, "''");
  const inner = `try {
"--- $(Get-Date)" | Add-Content -LiteralPath '${log}' -Encoding UTF8
${webcamInstallScript()}
} catch { "ERREUR : $($_.Exception.Message)" | Add-Content -LiteralPath '${log}' -Encoding UTF8; exit 1 }`;
  const encoded = Buffer.from(inner, "utf16le").toString("base64");
  const outer = `try { $p = Start-Process powershell.exe -Verb RunAs -WindowStyle Hidden -PassThru -Wait -ArgumentList '-NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encoded}'; exit $p.ExitCode } catch { "UAC : $($_.Exception.Message)" | Add-Content -LiteralPath '${log}' -Encoding UTF8; exit 5 }`;
  return new Promise((resolve) => {
    // A running camera keeps the old DLL loaded: stop it while the new one is copied.
    stopWebcam();
    const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", outer], { windowsHide: true, stdio: "ignore" });
    child.on("exit", () => {
      startWebcam();
      resolve(webcamStatus());
    });
    child.on("error", () => resolve(webcamStatus()));
  });
}
