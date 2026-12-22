import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { notify } from "./notify.ts";
import { IS_WIN } from "./platform.ts";
import { playAlarm } from "./unix.ts";
import { broadcast, phoneStatus, sendToPhone } from "./phone.ts";
import { playerAction, playerState } from "./player.ts";

/**
 * "Find my device": a phone makes the PC ring (alarm at full volume for 20 s, then the volume
 * goes back to what it was), and the PC makes a phone ring (while the Dualo app is open).
 */

const SOUND = join(process.env.WINDIR ?? "C:\\Windows", "Media", "Alarm01.wav");
let player: ChildProcess | null = null;
let stopTimer: NodeJS.Timeout | null = null;
let restore: { volume: number; muted: boolean } | null = null;

export function pcRinging(): boolean {
  return player !== null;
}

export async function ringPc(who: string): Promise<void> {
  if (player) return;
  try {
    const s = await playerState();
    restore = { volume: s.volume, muted: s.muted };
    if (s.muted) await playerAction("mute");
    await playerAction("volume", 100);
  } catch {
    restore = null;
  }
  const file = existsSync(SOUND) ? SOUND.replace(/'/g, "''") : "";
  const script = file
    ? `$p = New-Object System.Media.SoundPlayer '${file}'; $p.PlayLooping(); Start-Sleep -Seconds 20; $p.Stop()`
    : `1..20 | ForEach-Object { [System.Media.SystemSounds]::Exclamation.Play(); Start-Sleep -Seconds 1 }`;
  player = IS_WIN
    ? spawn("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", script], { windowsHide: true, stdio: "ignore" })
    : playAlarm();
  player.on("error", () => void stopPc());
  player.on("exit", () => void stopPc());
  stopTimer = setTimeout(() => void stopPc(), 21_000);
  notify({ to: "pc", kind: "device", title: `${who} fait sonner ce PC`, body: "Pour arrêter : Dualo › Commandes › Arrêter la sonnerie, ou depuis le téléphone." });
}

export async function stopPc(): Promise<void> {
  if (stopTimer) clearTimeout(stopTimer);
  stopTimer = null;
  const p = player;
  player = null;
  p?.kill();
  if (restore) {
    const r = restore;
    restore = null;
    try {
      await playerAction("volume", r.volume);
      if (r.muted) await playerAction("mute");
    } catch {
      /* volume helper gone */
    }
  }
}

/** Make one phone (or all of them) ring. False when it is not connected. */
export function ringPhone(deviceId: string | null, from: string): boolean {
  const msg = { type: "ring", from };
  if (deviceId) return sendToPhone(deviceId, msg);
  if (!phoneStatus().phones.length) return false;
  broadcast(msg);
  return true;
}
