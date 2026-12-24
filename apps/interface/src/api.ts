import type { Features, Os } from "./os";

export type Kind = "folder" | "image" | "video" | "audio" | "document" | "archive" | "code" | "other";
export type Entry = { name: string; path: string; kind: Kind; size: number; mtime: number; ext: string; meta?: string };
export type Root = { id: string; name: string; path?: string };
export type Status = { app: string; version: string; deviceName: string; authorized: boolean; local: boolean; ffmpeg: boolean; os?: Os; features?: Features; setup?: boolean; away?: { password: boolean } };
export type ComponentId = "firewall" | "ffmpeg" | "webcam" | "screen" | "uxplay" | "scrcpy" | "cloudflared";
export type Component = { id: ComponentId; state: "installed" | "present" | "absent" | "unavailable"; detail: string; size: number; admin: boolean; removable: boolean };
/** Android screens (scrcpy): phones adb sees, and the one being shown. */
export type AndroidStatus = {
  installed: boolean;
  phones: { serial: string; name: string; state: "ready" | "unauthorized" | "offline"; wifi: boolean }[];
  showing: { serial: string; name: string; live: boolean } | null;
  error: string;
  pairing: { state: "idle" | "waiting" | "pairing" | "done" | "error"; error: string };
};
export type SetupJob = { running: boolean; doing: ComponentId[]; results: Partial<Record<ComponentId, string>> };
export type Listing = { root: Root; path: string; entries: Entry[] };
export type VideoInfo = { info: { duration: number; vcodec: string | null; acodec: string | null; width: number; height: number }; direct: boolean };
export type Settings = { roots: Required<Root>[]; autostart: boolean; remoteControl: boolean; clipboard: boolean; port: number; deviceName: string; addresses: string[] };
export type Pairing = {
  code: string;
  expires: number;
  address: string | null;
  urls: string[];
  qr: string | null;
  appLink: string | null;
  appQr: string | null;
  metro: { state: "off" | "starting" | "ready" | "failed" | "missing"; port: number };
  port: number;
};
export type Battery = { level: number; charging: boolean; lowPower: boolean; at: number };
export type PhoneInfo = { deviceId: string; name: string; model: string; connectedAt: number; battery?: Battery };
export type PhoneStatus = { connected: boolean; name?: string; model?: string; connectedAt?: number; deviceId?: string; phones?: PhoneInfo[]; battery?: Battery;
  /** Picked, and here, but by its browser: no photos nor files of the phone. */
  browser?: boolean };
export type DeviceKind = "iphone" | "ipad" | "android" | "computer" | "tv" | "browser";
export type Device = {
  id: string; name: string; model: string; os?: string; kind: DeviceKind; createdAt: number; lastSeen: number; lastIp: string;
  phoneOnline: boolean; piloting: boolean;
  /** The app and the browsers of this device. */
  links: DeviceLink[];
};
export type DeviceLink = { id: string; browser: boolean; lastSeen: number; live: boolean };
export type Note = {
  id: number; at: number; to: "pc" | "phone"; kind: "file" | "pair" | "remote" | "device" | "windows" | "iphone" | "info";
  title: string; body: string; app?: string; device?: string; link?: string;
};
export type WinApp = { id: string; name: string; count: number; enabled: boolean };
export type PairRequest = { id: string; name: string; model: string; kind: DeviceKind; ip: string; createdAt: number };
export type PhoneAsset = { src: string; name: string; kind: "image" | "video"; width: number; height: number; duration: number; ctime: number; mtime: number };
export type GalleryType = "all" | "photo" | "video" | "screenshot";
export type PhoneAssets = { total: number; endCursor: string; hasNextPage: boolean; assets: PhoneAsset[] };
export type PhoneFiles = { path: string; entries: { name: string; path: string; kind: Kind; size: number; mtime: number }[] };
export type BrowseResult = { path: string | null; parent: string | null; dirs: { name: string; path: string }[] };

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: body !== undefined ? { "content-type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError(0, `Impossible de joindre le PC. ${/\.trycloudflare\.com$/.test(location.hostname) ? "Vérifie ta connexion Internet et que Dualo tourne sur le PC." : "Vérifie que Dualo tourne et que tu es sur le même Wi-Fi."}`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `Erreur ${res.status}`);
  return data as T;
}

const q = (o: Record<string, string>) => new URLSearchParams(o).toString();

/** Which phone the "iPhone" pages talk to when several are connected. */
let phoneDevice: string | null = null;
export function setPhoneDevice(id: string | null): void {
  phoneDevice = id;
}
export const currentPhoneDevice = () => phoneDevice;
const dev = (): Record<string, string> => (phoneDevice ? { device: phoneDevice } : {});

export type Transfer = { id: number; at: number; dir: "to-phone" | "to-pc"; via: "send" | "upload" | "clipboard" | "backup" | "download"; name: string; size: number; kind: string; device: string; deviceName: string; path?: string };
export type HistoryPage = { items: Transfer[]; total: number; more: boolean; devices: { id: string; name: string }[] };
export type IphoneNotifyStatus = { state: "off" | "missing" | "searching" | "connecting" | "connected" | "no-ancs" | "denied" | "error"; device: string; detail: string; enabled: boolean; available: boolean };
export type IphoneNotify = { status: IphoneNotifyStatus; apps: { id: string; name: string; on: boolean; count: number; last: number }[] };
export type RemoteAccess = { enabled: boolean; state: "off" | "starting" | "on" | "error" | "missing"; url: string; detail: string; available: boolean; password: boolean };
export type QuickAction = { id: string; label: string; kind: "ring" | "lock" | "sleep" | "shutdown" | "restart" | "logoff" | "open" | "command"; value?: string; confirm?: boolean; builtin?: boolean };
export type PlayerState = { stateKnown?: boolean; volume: number; muted: boolean; playing: boolean; app: string; title: string; artist: string; album: string; position: number; duration: number; canSeek: boolean; thumb: string };
export type ScreenInfo = { id: string; label: string; w: number; h: number; primary: boolean; virtual: boolean };
export type Clip = { enabled: boolean; kind: "none" | "text" | "image" | "files"; text: string; image: string; files: { name: string; size: number }[]; changedAt: number; from: string };

export const api = {
  status: () => call<Status>("GET", "/api/status"),
  roots: () => call<Root[]>("GET", "/api/roots"),
  list: (root: string, path: string) => call<Listing>("GET", `/api/list?${q({ root, path })}`),
  video: (root: string, path: string) => call<VideoInfo>("GET", `/api/video?${q({ root, path })}`),
  hls: (root: string, path: string) => call<{ url: string }>("GET", `/api/hls/start?${q({ root, path })}`),
  mkdir: (root: string, path: string, name: string) => call<{ ok: true }>("POST", `/api/mkdir?${q({ root, path })}`, { name }),
  settings: () => call<Settings>("GET", "/api/settings"),
  addRoot: (name: string, path: string) => call<{ roots: Settings["roots"] }>("POST", "/api/settings/roots", { name, path }),
  removeRoot: (id: string) => call<{ roots: Settings["roots"] }>("DELETE", `/api/settings/roots?${q({ id })}`),
  /** Send PC files (explorer) to one phone. */
  sendFilesToPhone: (root: string, paths: string[], device: string) =>
    call<{ saved: string[]; gallery: number }>("POST", `/api/phone/sendfiles?${q({ device })}`, { root, paths }),
  /** Copy photos or files of the phone into the PC's Downloads. */
  saveFromPhone: (srcs: string[]) => call<{ saved: string[]; link: string | null }>("POST", `/api/phone/save?${q(dev())}`, { srcs }),
  clipboard: () => call<Clip>("GET", "/api/clipboard"),
  sendClipboard: (text: string) => call<Clip>("POST", "/api/clipboard", { text }),
  sendClipboardFile: async (file: File): Promise<Clip> => {
    const r = await fetch("/api/clipboard", { method: "POST", headers: { "content-type": file.type || "application/octet-stream", "x-name": encodeURIComponent(file.name) }, body: file });
    const j = await r.json();
    if (!r.ok) throw new ApiError(r.status, j.error ?? "Erreur");
    return j as Clip;
  },
  setClipboardSync: (enabled: boolean) => call<Clip>("POST", "/api/settings/clipboard", { enabled }),
  remoteStatus: () => call<{ enabled: boolean; asking: string | null }>("GET", "/api/remote/status"),
  askRemote: () => call<{ enabled: boolean }>("POST", "/api/remote/ask"),
  setRemote: (enabled: boolean) => call<{ enabled: boolean; active: boolean }>("POST", "/api/settings/remote", { enabled }),
  setAutostart: (enabled: boolean) => call<{ autostart: boolean }>("POST", "/api/settings/autostart", { enabled }),
  pairing: () => call<Pairing>("GET", "/api/pairing"),
  renewCode: () => call<{ code: string; expires: number }>("POST", "/api/pairing/renew"),
  pendingPairs: () => call<PairRequest[]>("GET", "/api/pair/pending"),
  answerPair: (id: string, approve: boolean) => call<{ ok: true }>("POST", "/api/pair/answer", { id, approve }),
  claim: (code: string, name: string, model: string, kind: DeviceKind, client = "", os = "") =>
    call<{ request: string }>("POST", "/api/pair/claim", { code, name, model, kind, client, os }),
  claimAway: (password: string, name: string, model: string, kind: DeviceKind, client = "", os = "") =>
    call<{ request: string }>("POST", "/api/pair/claim", { password, name, model, kind, client, os }),
  waitPair: (id: string) => call<{ status: "pending" | "approved" | "refused" | "expired" }>("GET", `/api/pair/wait?${q({ id })}`),
  devices: () => call<Device[]>("GET", "/api/devices"),
  notifications: (since: number) => call<{ notes: Note[]; unread: number }>("GET", `/api/notifications?${q({ since: String(since) })}`),
  markNotificationsRead: () => call<{ ok: true }>("POST", "/api/notifications/read", {}),
  clearNotifications: () => call<{ ok: true }>("POST", "/api/notifications/clear"),
  winApps: () => call<WinApp[]>("GET", "/api/winnotify/apps"),
  setWinApp: (id: string, enabled: boolean) => call<WinApp[]>("POST", "/api/winnotify/apps", { id, enabled }),
  renameDevice: (id: string, name: string) => call<{ name: string }>("POST", "/api/devices/rename", { id, name }),
  revokeDevice: (id: string) => call<{ ok: true }>("POST", "/api/devices/revoke", { id }),
  me: () => call<{ id: string | null; name: string; kind: string; remoteUrl?: string }>("GET", "/api/me"),
  history: (p: Record<string, string>) => call<HistoryPage>("GET", `/api/history?${q(Object.fromEntries(Object.entries(p).filter(([, v]) => v)))}`),
  clearHistory: () => call<{ ok: boolean }>("POST", "/api/history/clear"),
  revealTransfer: (id: number) => call<{ ok: boolean }>("POST", "/api/history/reveal", { id }),
  components: () => call<{ components: Component[] }>("GET", "/api/components"),
  setupJob: () => call<SetupJob>("GET", "/api/components/job"),
  android: () => call<AndroidStatus>("GET", "/api/android"),
  startAndroid: (serial?: string) => call<AndroidStatus>("POST", "/api/android/start", { serial }),
  stopAndroid: () => call<AndroidStatus>("POST", "/api/android/stop", {}),
  pairAndroid: (on: boolean) => call<{ qr: string }>("POST", "/api/android/pair", { on }),
  installComponents: (ids: ComponentId[]) => call<SetupJob>("POST", "/api/components/install", { ids }),
  removeComponent: (id: ComponentId) => call<SetupJob>("POST", "/api/components/remove", { id }),
  firewall: () => call<{ missing: string[] }>("GET", "/api/firewall"),
  firewallAllow: () => call<{ missing: string[] }>("POST", "/api/firewall/allow"),
  iphoneNotify: () => call<IphoneNotify>("GET", "/api/iphonenotify"),
  setIphoneNotify: (body: { enabled?: boolean; app?: string; on?: boolean }) => call<IphoneNotify>("POST", "/api/iphonenotify", body),
  remoteAccess: () => call<RemoteAccess>("GET", "/api/remoteaccess"),
  setRemoteAccess: (enabled: boolean) => call<RemoteAccess>("POST", "/api/remoteaccess", { enabled }),
  setAwayPassword: (password: string) => call<RemoteAccess>("POST", "/api/remoteaccess/password", { password }),
  camera: () => call<{ live: boolean; webcam: { available: boolean; installed: boolean; state: string; detail: string } }>("GET", "/api/camera"),
  installWebcam: () => call<{ available: boolean; installed: boolean; state: string; detail: string }>("POST", "/api/webcam/install"),
  openUrl: (url: string) => call<{ opened: string }>("POST", "/api/openurl", { url }),
  typeText: (text: string, backspaces: number) => call<{ ok: boolean }>("POST", "/api/type", { text, backspaces }),
  dynamicLock: () => call<{ enabled: boolean }>("GET", "/api/dynamiclock"),
  setDynamicLock: (enabled: boolean) => call<{ enabled: boolean }>("POST", "/api/dynamiclock", { enabled }),
  ringPhone: (device?: string) => call<{ ok: boolean }>("POST", `/api/ring/phone${device ? `?${q({ device })}` : ""}`),
  actions: () => call<QuickAction[]>("GET", "/api/actions"),
  runAction: (id: string) => call<{ ok: boolean }>("POST", "/api/actions/run", { id }),
  saveAction: (a: { label: string; kind: "open" | "command"; value: string; confirm: boolean }) => call<QuickAction[]>("POST", "/api/actions", a),
  deleteAction: (id: string) => call<QuickAction[]>("POST", "/api/actions/delete", { id }),
  player: () => call<PlayerState>("GET", "/api/player"),
  playerAction: (action: string, value?: number) => call<PlayerState>("POST", "/api/player", { action, value }),
  screens: () => call<ScreenInfo[]>("GET", "/api/screens"),
  renameScreen: (id: string, name: string) => call<ScreenInfo[]>("POST", "/api/screens/rename", { id, name }),
  setPcName: (name: string) => call<{ deviceName: string }>("POST", "/api/settings/name", { name }),
  resetPairing: () => call<{ ok: true }>("POST", "/api/pairing/reset"),
  rename: (root: string, path: string, name: string) => call<{ name: string }>("POST", `/api/rename?${q({ root })}`, { path, name }),
  remove: (root: string, paths: string[]) => call<{ done: number; failed: string[] }>("POST", `/api/delete?${q({ root })}`, { paths }),
  phoneMkdir: (path: string, name: string) => call<{ ok: true }>("POST", `/api/phone/mkdir?${q(dev())}`, { path, name }),
  phoneRename: (path: string, name: string) => call<{ name: string }>("POST", `/api/phone/rename?${q(dev())}`, { path, name }),
  phoneDelete: (srcs: string[]) => call<{ removed: number }>("POST", `/api/phone/delete?${q(dev())}`, { srcs }),
  phoneStatus: () => call<PhoneStatus>("GET", "/api/phone/status"),
  phoneAssets: (after: string | undefined, type: GalleryType, order: "desc" | "asc" = "desc") =>
    call<PhoneAssets>("GET", `/api/phone/assets?${q({ first: "80", type, order, ...(after ? { after } : {}), ...dev() })}`),
  phoneFiles: (path: string) => call<PhoneFiles>("GET", `/api/phone/files?${q({ path, ...dev() })}`),
  phoneHls: (src: string) => call<{ url: string }>("GET", `/api/phone/hls/start?${q({ src, ...dev() })}`),
  browse: (path?: string) => call<BrowseResult>("GET", `/api/browse${path ? `?${q({ path })}` : ""}`),
};

export const fileUrl = (root: string, path: string, download = false) =>
  `/api/file?${q({ root, path, ...(download ? { download: "1" } : {}) })}`;
export const thumbUrl = (root: string, path: string, mtime: number) =>
  `/api/thumb?${q({ root, path, v: String(Math.floor(mtime)) })}`;

/** Preview of a transferred photo or video still on the PC (seen on the PC only). */
export const transferThumb = (id: number) => `/api/history/thumb?${q({ id: String(id) })}`;

export const phoneUrl = {
  thumb: (src: string) => `/api/phone/thumb?${q({ src, ...dev() })}`,
  jpeg: (src: string) => `/api/phone/jpeg?${q({ src, ...dev() })}`,
  raw: (src: string, download = false) => `/api/phone/raw?${q({ src, ...(download ? { download: "1" } : {}), ...dev() })}`,
};

/** Where an upload goes: a folder of the PC, or the iPhone ("Reçus du PC"). */
export type UploadTarget = { root: string; path: string } | "phone";
/** Photos/videos the iPhone put in its gallery during the current batch of sends. */
export let galleryCount = 0;
export const resetGalleryCount = () => (galleryCount = 0);

const uploadUrl = (t: UploadTarget) => (t === "phone" ? `/api/phone/send?${q(dev())}` : `/api/upload?${q({ root: t.root, path: t.path })}`);

/** Upload with progress (fetch has no upload progress). A send to the PC starts again by itself when the Wi-Fi drops. */
export function upload(
  target: UploadTarget,
  file: File,
  onProgress: (fraction: number) => void,
): { promise: Promise<string[]>; cancel: () => void } {
  let xhr: XMLHttpRequest | null = null;
  let cancelled = false;
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  const url = target === "phone" ? uploadUrl(target) : `${uploadUrl(target)}&${q({ id })}`;
  const once = () =>
    new Promise<string[]>((resolve, reject) => {
      const x = (xhr = new XMLHttpRequest());
      x.open("POST", url);
      x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
      x.onload = () => {
        let data: { saved?: string[]; gallery?: number; error?: string } = {};
        try {
          data = JSON.parse(x.responseText);
        } catch {
          /* ignore */
        }
        if (x.status >= 200 && x.status < 300) {
          // Sent to the phone: say where photos and videos ended up.
          if (data.gallery) galleryCount += data.gallery;
          resolve(data.saved ?? []);
        } else reject(new ApiError(x.status, data.error ?? `Erreur ${x.status}`));
      };
      x.onerror = () => reject(new ApiError(0, "Connexion perdue pendant l'envoi"));
      x.onabort = () => reject(new ApiError(499, "Envoi annulé"));
      const form = new FormData();
      form.append("file", file, file.name);
      x.send(form);
    });
  const run = async () => {
    for (let attempt = 0; ; attempt++) {
      try {
        if (cancelled) throw new ApiError(499, "Envoi annulé");
        if (target !== "phone") {
          // Room on the disk? Already there (only the answer was lost)?
          const r = await call<{ saved?: string[] }>("GET", `/api/upload/check?${q({ root: target.root, path: target.path, size: String(file.size), id })}`);
          if (r.saved) return r.saved;
          if (cancelled) throw new ApiError(499, "Envoi annulé");
        }
        return await once();
      } catch (e) {
        if (cancelled) throw new ApiError(499, "Envoi annulé");
        if ((e as ApiError).status !== 0 || target === "phone" || attempt >= 4) throw e;
        onProgress(0);
        await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      }
    }
  };
  return {
    promise: run(),
    cancel: () => {
      cancelled = true;
      xhr?.abort();
    },
  };
}

export function formatSize(n: number): string {
  if (n < 1024) return `${n} o`;
  const units = ["Ko", "Mo", "Go", "To"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toLocaleString("fr-FR", { maximumFractionDigits: v < 10 ? 1 : 0 })} ${units[i]}`;
}

export function formatDate(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return `Aujourd'hui, ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}

export function formatDuration(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}
