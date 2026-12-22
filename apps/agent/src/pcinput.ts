import { spawn, spawnSync } from "node:child_process";
import { HttpError } from "./http.ts";
import { loadConfig } from "./config.ts";
import { notify } from "./notify.ts";
import { IS_WIN, features } from "./platform.ts";
import { open } from "./unix.ts";
import { sendInput } from "./remote.ts";

/**
 * Small actions a phone does on the PC:
 * - open a link (seen on the iPhone) in the PC's browser;
 * - dictate: text typed (or spoken with iOS dictation) on the iPhone is written on the PC,
 *   where the cursor is;
 * - "lock when I leave": Windows' own Dynamic Lock (locks the PC when the paired phone goes out
 *   of Bluetooth range), switched on or off from Dualo.
 */

/** Open an http(s) link in the PC's default browser. */
export function openUrl(raw: string, who: string): string {
  const url = String(raw ?? "").trim().split(/\s+/).find((w) => /^https?:\/\/\S+$/i.test(w));
  if (!url || url.length > 4000) throw new HttpError(400, "Ce n'est pas un lien (http ou https)");
  if (!IS_WIN) open(url);
  // url.dll opens it with the default browser, without going through a command line.
  else spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url], { detached: true, stdio: "ignore", windowsHide: true }).unref();
  notify({ to: "pc", kind: "device", title: `Lien ouvert par ${who}`, body: url, link: url });
  return url;
}

/** Type text on the PC (after `backspaces` presses of Backspace): dictation from the phone. */
export function typeText(text: string, backspaces: number): void {
  if (loadConfig().remoteControl === false) throw new HttpError(403, "Le pilotage de ce PC est désactivé (Réglages › Pilotage).");
  if (!features.remote) throw new HttpError(503, features.remoteReason);
  const n = Math.max(0, Math.min(2000, Math.floor(backspaces || 0)));
  for (let i = 0; i < n; i++) sendInput("key 8 tap");
  const t = String(text ?? "").slice(0, 20_000);
  if (t) sendInput("text " + Buffer.from(t, "utf16le").toString("base64"));
}

// ---------- Dynamic Lock (Windows) ----------

const GOODBYE = "HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon";

export function dynamicLock(): { enabled: boolean } {
  if (!features.dynamicLock) return { enabled: false };
  const r = spawnSync("reg", ["query", GOODBYE, "/v", "EnableGoodbye"], { windowsHide: true, encoding: "utf8" });
  return { enabled: r.status === 0 && /0x1\b/.test(r.stdout) };
}

export function setDynamicLock(on: boolean): { enabled: boolean } {
  if (!features.dynamicLock) return { enabled: false };
  spawnSync("reg", ["add", GOODBYE, "/v", "EnableGoodbye", "/t", "REG_DWORD", "/d", on ? "1" : "0", "/f"], { windowsHide: true });
  return dynamicLock();
}
