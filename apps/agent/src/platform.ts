import { existsSync } from "node:fs";
import { homedir, release } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * What changes from one system to another: where the bundled programs are, and what Dualo can do.
 * On Windows the native work is done by tray/*.ps1 and tray/*.exe; on macOS and Linux by
 * dualo-helper (apps/helper, Rust), which speaks the same protocol.
 */

export type Os = "windows" | "macos" | "linux";
export const OS: Os = process.platform === "win32" ? "windows" : process.platform === "darwin" ? "macos" : "linux";
export const IS_WIN = OS === "windows";
export const IS_MAC = OS === "macos";
export const IS_LINUX = OS === "linux";
export const OS_NAME = { windows: "Windows", macos: "macOS", linux: "Linux" }[OS];

export const AGENT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EXE = IS_WIN ? ".exe" : "";

/** Windows: the parts the user chose to install (components.ts), next to the installed app: it may be on another drive than C:. */
export const COMPONENTS_DIR = existsSync(join(AGENT_DIR, "..", "packages", "components.json"))
  ? join(AGENT_DIR, "..", "components")
  : join(process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "Dualo", "components");

/** A program installed by the user's choice, shipped with the app, or prepared next to the sources. */
export function bundled(dir: string, name: string): string | null {
  const places = [...(IS_WIN ? [join(COMPONENTS_DIR, dir, name + EXE)] : []), join(AGENT_DIR, "..", dir, name + EXE), join(AGENT_DIR, "..", "desktop", "src-tauri", dir, name + EXE)];
  return places.find((p) => existsSync(p)) ?? null;
}

/** Where the PC has this program, looking through PATH (null: nowhere). */
export function onPath(name: string): string | null {
  for (const dir of (process.env.PATH ?? "").split(delimiter)) if (dir && existsSync(join(dir, name + EXE))) return join(dir, name + EXE);
  return null;
}

/** Apps started from the macOS Finder don't get Homebrew's folders in their PATH. */
function installed(name: string): string {
  if (IS_MAC) for (const dir of ["/opt/homebrew/bin", "/usr/local/bin"]) if (existsSync(join(dir, name))) return join(dir, name);
  return name;
}

const findFfmpeg = () => process.env.DUALO_FFMPEG || bundled("ffmpeg", "ffmpeg") || installed("ffmpeg");
const findFfprobe = () => process.env.DUALO_FFPROBE || bundled("ffmpeg", "ffprobe") || installed("ffprobe");
export let FFMPEG = findFfmpeg();
export let FFPROBE = findFfprobe();
/** Look again, after a program was installed or removed (importers see the new values). */
export function refreshPrograms(): void {
  FFMPEG = findFfmpeg();
  FFPROBE = findFfprobe();
}

export const HELPER =
  process.env.DUALO_HELPER || bundled("helper", "dualo-helper") || join(AGENT_DIR, "..", "helper", "target", "release", `dualo-helper${EXE}`);

/** X11 is needed to film the screen and move the mouse: Wayland forbids both to ordinary apps. */
const WAYLAND = IS_LINUX && (process.env.XDG_SESSION_TYPE === "wayland" || Boolean(process.env.WAYLAND_DISPLAY));

export type Features = {
  /** Live screen, mouse and keyboard. */
  remote: boolean;
  /** Why remote control is off (shown to the user), "" when it is on. */
  remoteReason: string;
  laser: boolean;
  webcam: boolean;
  airplay: boolean;
  secondScreen: boolean;
  /** This computer's notifications, on the phone. */
  osNotifications: boolean;
  dynamicLock: boolean;
};

export const features: Features = {
  remote: IS_WIN || (existsSync(HELPER) && !WAYLAND),
  remoteReason: WAYLAND
    ? "Le contrôle à distance ne marche pas encore avec Wayland. Sur l'écran de connexion de Linux, choisis une session « Xorg » ou « X11 »."
    : IS_WIN || existsSync(HELPER)
      ? ""
      : "Le programme de contrôle à distance est absent de cette installation.",
  laser: IS_WIN || (IS_LINUX && existsSync(HELPER) && !WAYLAND),
  // MFCreateVirtualCamera appeared with Windows 11 (build 22000).
  // Linux: v4l2loopback (linuxcam.ts). macOS wants an extension signed by a paid Apple account.
  webcam: IS_LINUX || (IS_WIN && Number(release().split(".")[2]) >= 22000),
  airplay: true,
  secondScreen: IS_WIN,
  // macOS gives no way to read the notifications of other apps.
  osNotifications: IS_WIN || IS_LINUX,
  dynamicLock: IS_WIN,
};
