import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { latestFrame } from "./camera.ts";
import { FFMPEG } from "./platform.ts";

/**
 * The "Dualo" webcam on Linux: v4l2loopback, a kernel module most distributions offer, makes a camera
 * that shows what a program writes in it. Dualo writes the phone's pictures there with ffmpeg.
 * The module needs an administrator once (the system's own password window, through pkexec).
 */

const NAME = "Dualo";
const SIZE = "1280:720";
const FPS = 25;

/** The camera's file (/dev/video42), "" when the module is not set up. */
export function cameraDevice(): string {
  const dir = "/sys/class/video4linux";
  try {
    for (const v of readdirSync(dir)) if (readFileSync(`${dir}/${v}/name`, "utf8").trim() === NAME && existsSync(`/dev/${v}`)) return `/dev/${v}`;
  } catch {
    /* no camera at all */
  }
  return "";
}

let runner: ChildProcess | null = null;
let timer: NodeJS.Timeout | null = null;
let retry: NodeJS.Timeout | null = null;
let state: "off" | "starting" | "on" | "error" = "off";
let detail = "";
let blank: Buffer | null = null;

export const linuxcamStatus = () => ({ available: true, installed: cameraDevice() !== "", state, detail });

/** What apps see while no phone films: a plain picture (a camera without pictures leaves their list). */
function blankPicture(): Promise<Buffer | null> {
  return new Promise((done) => {
    const p = spawn(FFMPEG, ["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", `color=c=0x0b1020:s=${SIZE.replace(":", "x")}`, "-frames:v", "1", "-f", "mjpeg", "-"], {
      stdio: ["ignore", "pipe", "ignore"],
    });
    const parts: Buffer[] = [];
    p.stdout.on("data", (d: Buffer) => parts.push(d));
    p.on("error", () => done(null));
    p.on("close", () => done(parts.length ? Buffer.concat(parts) : null));
  });
}

export async function startLinuxcam(): Promise<void> {
  const device = cameraDevice();
  if (runner || state === "starting" || !device) return;
  state = "starting";
  blank ??= await blankPicture();
  if ((state as string) !== "starting") return; // stopped meanwhile
  const child = spawn(
    FFMPEG,
    [
      "-hide_banner", "-loglevel", "error", "-fflags", "nobuffer", "-probesize", "32", "-analyzeduration", "0",
      "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-",
      "-vf", `scale=${SIZE}:force_original_aspect_ratio=decrease,pad=${SIZE}:-1:-1,setsar=1,format=yuv420p`,
      "-fps_mode", "passthrough", "-f", "v4l2", device,
    ],
    { stdio: ["pipe", "ignore", "pipe"] },
  );
  runner = child;
  let said = "";
  child.stderr?.on("data", (d) => (said = (said + d).slice(-300)));
  child.stdin?.on("error", () => {});
  let last: Buffer | null = null;
  let at = 0;
  const mine = setInterval(() => {
    const picture = latestFrame() ?? blank;
    if (!picture || !child.stdin?.writable || child.stdin.writableLength > 1_000_000) return;
    // The same picture again: twice a second is enough to keep the camera alive.
    if (picture === last && Date.now() - at < 500) return;
    last = picture;
    at = Date.now();
    child.stdin.write(picture);
    if (state === "starting") {
      state = "on";
      detail = "";
    }
  }, 1000 / FPS);
  timer = mine;
  const ended = () => {
    clearInterval(mine);
    if (runner !== child) return;
    runner = null;
    if (state === "off") return;
    state = "error";
    detail = `La caméra s'est arrêtée, nouvel essai… ${said.trim().split("\n").pop() ?? ""}`.trim();
    retry = setTimeout(() => void startLinuxcam(), 15_000);
    retry.unref();
  };
  child.on("error", ended);
  child.on("exit", ended);
}

export function stopLinuxcam(): void {
  if (retry) clearTimeout(retry);
  if (timer) clearInterval(timer);
  retry = timer = null;
  state = "off";
  runner?.stdin?.end();
  runner = null;
}

/** Run as administrator: the module from the distribution, then a camera called Dualo, now and at each start. */
const INSTALL = `set -e
PATH=/usr/sbin:/usr/bin:/sbin:/bin
# Someone else's virtual camera (OBS…) is left alone.
if [ ! -f /etc/modprobe.d/dualo-webcam.conf ]; then
  if [ -d /sys/module/v4l2loopback ] || grep -rqs '^options v4l2loopback' /etc/modprobe.d; then exit 13; fi
fi
if ! modinfo v4l2loopback >/dev/null 2>&1; then
  if command -v apt-get >/dev/null; then
    export DEBIAN_FRONTEND=noninteractive
    apt-get update || true
    apt-get install -y "linux-headers-$(uname -r)" || true
    # Ubuntu's version does not follow every kernel: a package left half installed would block apt.
    apt-get install -y v4l2loopback-dkms || { apt-get purge -y v4l2loopback-dkms || true; exit 12; }
  elif command -v dnf >/dev/null; then dnf install -y v4l2loopback
  elif command -v pacman >/dev/null; then pacman -S --noconfirm --needed v4l2loopback-dkms
  elif command -v zypper >/dev/null; then zypper --non-interactive install v4l2loopback-kmp-default
  else exit 11; fi
fi
modinfo v4l2loopback >/dev/null 2>&1 || exit 12
echo 'options v4l2loopback video_nr=42 card_label=Dualo exclusive_caps=1' > /etc/modprobe.d/dualo-webcam.conf
echo v4l2loopback > /etc/modules-load.d/dualo-webcam.conf
modprobe v4l2loopback || exit 14
`;

const WHY: Record<number, string> = {
  11: "Dualo ne connaît pas l'installateur de ton Linux : installe le paquet v4l2loopback, puis réessaie.",
  12: "Le module v4l2loopback n'a pas pu être préparé pour ton noyau Linux : la version de ta distribution ne suit pas ce noyau, ou il manque ses en-têtes (linux-headers).",
  13: "Une autre caméra virtuelle (OBS, par exemple) utilise déjà v4l2loopback : Dualo n'y touche pas.",
  14: "Linux refuse de charger v4l2loopback. Si le démarrage sécurisé (Secure Boot) est actif, il faut d'abord approuver sa clé au redémarrage.",
  126: "Autorisation refusée.",
  127: "Autorisation refusée, ou pkexec est absent.",
};

/** One password, from the Camera page. */
export function installLinuxcam(): Promise<ReturnType<typeof linuxcamStatus>> {
  return new Promise((done) => {
    const args = ["/bin/sh", "-c", INSTALL];
    const [file, ...rest] = process.getuid?.() === 0 ? args : ["pkexec", ...args];
    const child = spawn(file, rest, { stdio: ["ignore", "ignore", "pipe"] });
    let said = "";
    child.stderr?.on("data", (d) => (said = (said + d).slice(-2000)));
    let over = false;
    const end = (code: number) => {
      if (over) return;
      over = true;
      detail = code ? (WHY[code] ?? `Installation impossible (code ${code}).`) : "";
      if (code) console.warn(`[webcam] installation : code ${code} ${said.trim().slice(-500)}`);
      // The camera's file appears a moment after the module.
      setTimeout(() => void startLinuxcam().then(() => done(linuxcamStatus())), 800);
    };
    child.on("error", () => end(127));
    child.on("exit", (code) => end(code ?? 1));
  });
}
