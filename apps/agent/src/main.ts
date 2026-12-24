import { spawn } from "node:child_process";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import { basename, dirname, join, resolve, normalize } from "node:path";
import QRCode from "qrcode";
import { clientIp, deviceOf, isAuthorized, isLocal, lanAddresses, detectRoutedAddresses, viaTunnel, COOKIE } from "./auth.ts";
import { answer, claim, claimWithPassword, deviceByToken, deviceLines, pairingCode, pendingRequests, proofs, renameDevice, renewCode, revokeAll, revokeDevice, setAwayPassword, waitForAnswer } from "./devices.ts";
import { loadConfig, saveConfig, CONFIG_DIR, FOLDERS } from "./config.ts";
import { clearFeed, feed, markRead, notify, plural } from "./notify.ts";
import { setWinApp, winApps } from "./winnotify.ts";
import { stopLinuxNotify } from "./linuxnotify.ts";
import { findRoot, listDir, safePath, serveFile, kindOf } from "./files.ts";
import { HttpError, readJson, readRaw, sendJson } from "./http.ts";
import app from "../../desktop/package.json" with { type: "json" };
import { cleanComponents, installComponents, listComponents, removeComponent, setupJob, setupNeeded, updateComponents } from "./components.ts";
import { features, IS_WIN, OS } from "./platform.ts";
import { reveal } from "./unix.ts";
import { cleanCache, hasFfmpeg, hlsDir, playableDirectly, probe, startHls, stopAllTranscodes, thumbnail } from "./media.ts";
import { saveAs } from "./savedialog.ts";
import { checkRoom, cleanName, receiveUpload, savePulled } from "./upload.ts";
import { recycle, renameEntry } from "./actions.ts";
import {
  ask, currentPhone, forgetPhoneCache, phoneStat, handleUpgrade, isPhoneOnline, withPhone, outboxClear, outboxPath, outboxPrepare, phoneStatus, phoneThumb, pullToCache, servePhoneFile,
} from "./phone.ts";
import { expoLink, metroState, openMetroGate, prepareMetro, setMetroHost, stopMetro } from "./metro.ts";
import { askRemote, handleRemoteUpgrade, listScreens, remoteStatus, renameScreen, stopRemote, warmRemote } from "./remote.ts";
import { firewallAllow, firewallMissing } from "./firewall.ts";
import { deleteAction, listActions, runAction, saveAction } from "./quickactions.ts";
import { pcRinging, ringPhone, stopPc } from "./ring.ts";
import { dynamicLock, openUrl, setDynamicLock, typeText } from "./pcinput.ts";
import { handleLaserUpgrade, stopLaser } from "./laser.ts";
import { cameraStatus, handleCameraUpgrade, latestFrame, startCamera, stopCamera } from "./camera.ts";
import { installWebcam, startWebcam, stopWebcam, webcamStatus } from "./webcam.ts";
import { lanHosts, setRemoteAccess, startTunnel, stopTunnel, tunnelStatus, tunnelUrl } from "./tunnel.ts";
import { ancsApps, ancsStatus, setAncsApp, setAncsEnabled, startAncs, stopAncs } from "./ancs.ts";
import { playerAction, playerState, stopPlayer, THUMB_FILE } from "./player.ts";
import { clearHistory, getTransfer, record, search } from "./history.ts";
import { clipboardState, clipFile, offerFile, receiveFromPhone, refreshPcClipboard, startClipboard } from "./clipboard.ts";
import { broadcast, onPhoneChange } from "./phone.ts";
import "./backup.ts";
import { androidStatus, shutAndroid, startAndroid, startPairing, stopAndroid, stopPairing } from "./android.ts";
import { airplayStatus, ensureReceiver, handleAirplayUpgrade, startRecording, stopReceiver, stopRecording } from "./airplay.ts";
import {
  AGENT_DIR, autostartEnabled, listDrives, listSubdirs, openInBrowser, setAutostart, startTray, stopTray,
} from "./system.ts";

const VERSION = app.version;
const PUBLIC = join(AGENT_DIR, "public");
const args = new Set(process.argv.slice(2));
const firstRun = !existsSync(join(CONFIG_DIR, "config.json"));
const cfg = loadConfig();
const networkReady = detectRoutedAddresses();
// The installed app re-registers "start with Windows" each time it starts (unless switched off in
// the settings): the entry then always comes from the app itself, wherever it was installed from.
if ((firstRun || (process.env.DUALO_APP_EXE && cfg.autostart !== false)) && !args.has("--no-autostart")) {
  try {
    setAutostart(true);
  } catch (e) {
    console.warn("Démarrage automatique non activé :", (e as Error).message);
  }
}

type Handler = (req: IncomingMessage, res: ServerResponse, url: URL) => Promise<void> | void;

function localOnly(h: Handler): Handler {
  return (req, res, url) => {
    if (!isLocal(req)) throw new HttpError(403, "Réservé au PC");
    return h(req, res, url);
  };
}

/** Links in the QR codes carry the 6-digit pairing code, never a permanent secret. */
function pairingUrls(code: string): string[] {
  return lanAddresses().map((ip) => `http://${ip}:${cfg.port}/pair?code=${code}`);
}

const cookie = (token: string) => `${COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax`;
const ipOf = (req: IncomingMessage) => clientIp(req);

function srcParam(url: URL): string {
  const src = url.searchParams.get("src") ?? "";
  if (!/^[af]:/.test(src)) throw new HttpError(400, "Source invalide");
  return src;
}

const asked = new Map<string, number>();
/** Files received lately, by the id the phone gave to each send. */
const received = new Map<string, string[]>();

/** The last video of the phone's screen, while its "Enregistrer sous" window is open. */
let saving: ReturnType<typeof saveAs> | null = null;

const routes: Record<string, Handler> = {
  "GET /api/status": async (req, res, url) => {
    sendJson(res, 200, {
      app: "dualo",
      version: VERSION,
      deviceName: cfg.deviceName,
      authorized: isAuthorized(req, url),
      local: isLocal(req),
      ffmpeg: await hasFfmpeg(),
      os: OS,
      features,
      ...(isLocal(req) && setupNeeded() ? { setup: true } : {}),
      // Outside home, nobody may be at the PC to click "Autoriser".
      ...(viaTunnel(req) && !isAuthorized(req, url) ? { away: { password: tunnelStatus().password } } : {}),
    });
  },

  /** A phone looks for its PC on this network. */
  "GET /api/hello": (_req, res, url) => {
    const n = url.searchParams.get("n") ?? "";
    if (!/^[\w-]{16,64}$/.test(n)) throw new HttpError(400, "Demande invalide");
    sendJson(res, 200, { app: "dualo", proofs: proofs(n) });
  },

  "GET /api/roots": (req, res) => {
    const local = isLocal(req);
    sendJson(res, 200, cfg.roots.map((r) => ({ id: r.id, name: r.name, ...(local ? { path: r.path } : {}) })));
  },

  "GET /api/list": async (_req, res, url) => {
    const root = findRoot(url.searchParams.get("root"));
    const path = url.searchParams.get("path") ?? "";
    const entries = await listDir(root, path);
    sendJson(res, 200, { root: { id: root.id, name: root.name }, path, entries });
  },

  "GET /api/file": async (req, res, url) => {
    const root = findRoot(url.searchParams.get("root"));
    const abs = safePath(root, url.searchParams.get("path"));
    await serveFile(req, res, abs, { download: url.searchParams.get("download") === "1" });
  },

  "GET /api/thumb": async (req, res, url) => {
    const root = findRoot(url.searchParams.get("root"));
    const abs = safePath(root, url.searchParams.get("path"));
    const k = kindOf(abs);
    if (k !== "image" && k !== "video") throw new HttpError(400, "Pas d'aperçu pour ce type");
    const file = await thumbnail(abs);
    await serveFile(req, res, file, { cache: "private, max-age=86400" });
  },

  "GET /api/video": async (_req, res, url) => {
    const root = findRoot(url.searchParams.get("root"));
    const abs = safePath(root, url.searchParams.get("path"));
    const info = await probe(abs);
    sendJson(res, 200, { info, direct: playableDirectly(info) });
  },

  "GET /api/hls/start": async (_req, res, url) => {
    const root = findRoot(url.searchParams.get("root"));
    const abs = safePath(root, url.searchParams.get("path"));
    const key = await startHls(abs);
    sendJson(res, 200, { url: `/api/hls/${key}/index.m3u8` });
  },

  /** Asked before each file: a browser does not show an answer that comes in the middle of a send. */
  "GET /api/upload/check": async (_req, res, url) => {
    const root = findRoot(url.searchParams.get("root"));
    await checkRoom(safePath(root, url.searchParams.get("path")), Number(url.searchParams.get("size") ?? 0));
    // The phone lost our answer and asks again: that file is already here.
    sendJson(res, 200, { ok: true, saved: received.get(url.searchParams.get("id") ?? "") });
  },

  "POST /api/upload": async (req, res, url) => {
    const root = findRoot(url.searchParams.get("root"));
    const dir = safePath(root, url.searchParams.get("path"));
    const from = deviceOf(req, url);
    const saved = await receiveUpload(req, dir).catch((e) => {
      console.warn(`[envoi] ${new Date().toLocaleString("fr-FR")} ${from?.model ?? "PC"}, ${req.headers["content-length"] ?? "?"} octets : ${(e as Error).message}`);
      throw e;
    });
    const sendId = url.searchParams.get("id");
    if (sendId) {
      received.set(sendId, saved);
      if (received.size > 500) received.delete(received.keys().next().value!);
    }
    if (from) {
      for (const name of saved) {
        const path = join(dir, name);
        const size = (await stat(path).catch(() => null))?.size ?? 0;
        record({ dir: "to-pc", via: "upload", name, size, device: from.id, deviceName: from.name, path });
      }
    }
    if (from && saved.length) {
      const where = url.searchParams.get("path") || "";
      notify({
        to: "pc",
        kind: "file",
        device: from.name,
        title: `${from.name} a envoyé ${plural(saved.length, "fichier", "fichiers")}`,
        body: saved.length === 1 ? `${saved[0]} → ${root.name}${where ? "/" + where : ""}` : `Dans ${root.name}${where ? "/" + where : ""}`,
        link: `#/pc/${root.id}${where ? "/" + where.split("/").map(encodeURIComponent).join("/") : ""}`,
      });
    }
    sendJson(res, 200, { saved });
  },

  "POST /api/mkdir": async (req, res, url) => {
    const root = findRoot(url.searchParams.get("root"));
    const { name } = await readJson<{ name: string }>(req);
    const dir = safePath(root, url.searchParams.get("path"));
    const target = join(dir, cleanName(name ?? ""));
    if (existsSync(target)) throw new HttpError(409, "Un élément porte déjà ce nom");
    await mkdir(target);
    sendJson(res, 200, { ok: true });
  },

  "POST /api/rename": async (req, res, url) => {
    const root = findRoot(url.searchParams.get("root"));
    const { path, name } = await readJson<{ path: string; name: string }>(req);
    sendJson(res, 200, { name: await renameEntry(root, path, name) });
  },

  "POST /api/delete": async (req, res, url) => {
    const root = findRoot(url.searchParams.get("root"));
    const { paths } = await readJson<{ paths: string[] }>(req);
    if (!Array.isArray(paths) || paths.length > 500) throw new HttpError(400, "Liste invalide");
    sendJson(res, 200, await recycle(root, paths));
  },

  // ----- iPhone (through the app's WebSocket) -----
  "GET /api/phone/status": (_req, res) => sendJson(res, 200, phoneStatus()),

  "GET /api/phone/assets": async (_req, res, url) => {
    const data = await ask("assets", {
      after: url.searchParams.get("after") || undefined,
      first: Math.min(Number(url.searchParams.get("first")) || 60, 200),
      type: url.searchParams.get("type") || "all",
      order: url.searchParams.get("order") === "asc" ? "asc" : "desc",
    });
    sendJson(res, 200, data);
  },

  "GET /api/phone/files": async (_req, res, url) => {
    sendJson(res, 200, await ask("files", { path: url.searchParams.get("path") ?? "" }));
  },

  "GET /api/phone/raw": async (req, res, url) => {
    const download = url.searchParams.get("download") === "1";
    if (download && !/bytes=(?!0-)/.test(String(req.headers.range ?? ""))) {
      const src = srcParam(url);
      const ph = currentPhone();
      void phoneStat(src)
        .then((s) => record({ dir: "to-pc", via: "download", name: s.name, size: s.size, device: ph.deviceId, deviceName: ph.name }))
        .catch(() => {});
    }
    await servePhoneFile(req, res, srcParam(url), download);
  },

  "GET /api/phone/thumb": async (req, res, url) => {
    await serveFile(req, res, await phoneThumb(srcParam(url), "thumb"), { cache: "private, max-age=86400" });
  },

  "GET /api/phone/jpeg": async (req, res, url) => {
    await serveFile(req, res, await phoneThumb(srcParam(url), "jpeg"), { cache: "private, max-age=86400" });
  },

  "GET /api/phone/hls/start": async (_req, res, url) => {
    const local = await pullToCache(srcParam(url));
    const key = await startHls(local);
    sendJson(res, 200, { url: `/api/hls/${key}/index.m3u8` });
  },

  "POST /api/phone/mkdir": async (req, res) => {
    const { path, name } = await readJson<{ path: string; name: string }>(req);
    sendJson(res, 200, await ask("mkdir", { path: path ?? "", name: cleanName(name ?? "") }));
  },

  "POST /api/phone/rename": async (req, res) => {
    const { path, name } = await readJson<{ path: string; name: string }>(req);
    const out = await ask("rename", { path, name: cleanName(name ?? "") });
    forgetPhoneCache();
    sendJson(res, 200, out);
  },

  "POST /api/phone/delete": async (req, res) => {
    const { srcs } = await readJson<{ srcs: string[] }>(req);
    if (!Array.isArray(srcs) || !srcs.every((s) => /^[af]:/.test(s)) || srcs.length > 500) throw new HttpError(400, "Liste invalide");
    // Deleting from the gallery shows a confirmation on the iPhone: leave time to answer.
    const out = await ask("delete", { srcs }, 120_000);
    forgetPhoneCache();
    sendJson(res, 200, out);
  },

  /** Send files already on the PC (explorer menu) to the phone picked with ?device=. */
  "POST /api/phone/sendfiles": async (req, res) => {
    const { root: rootId, paths } = await readJson<{ root: string; paths: string[] }>(req);
    const root = findRoot(rootId);
    const files = (Array.isArray(paths) ? paths : []).map((p) => safePath(root, String(p)));
    let gallery = 0;
    const names: string[] = [];
    for (const abs of files) {
      const st = await stat(abs).catch(() => null);
      if (!st?.isFile()) continue;
      const name = basename(abs);
      const r = await ask<{ gallery?: boolean }>("download", { url: `/api/clipboard/file/${offerFile(abs)}`, name }, 30 * 60_000);
      if (r?.gallery) gallery++;
      names.push(name);
      const ph = currentPhone();
      record({ dir: "to-phone", via: "send", name, size: st.size, device: ph.deviceId, deviceName: ph.name, path: abs });
    }
    if (!names.length) throw new HttpError(400, "Aucun fichier à envoyer");
    notify({
      to: "phone",
      kind: "file",
      title: `${cfg.deviceName} t'a envoyé ${plural(names.length, "fichier", "fichiers")}`,
      body: gallery ? `${plural(gallery, "photo ou vidéo", "photos ou vidéos")} dans Photos › Dualo` : "Dans Fichiers › Dualo › Reçus du PC",
    });
    sendJson(res, 200, { saved: names, gallery });
  },

  /** The other way: photos and files of the phone, put in the PC's Downloads. */
  "POST /api/phone/save": localOnly(async (req, res) => {
    const { srcs } = await readJson<{ srcs: string[] }>(req);
    if (!Array.isArray(srcs) || !srcs.length || !srcs.every((s) => /^[af]:/.test(s)) || srcs.length > 500) throw new HttpError(400, "Liste invalide");
    const ph = currentPhone();
    const saved: string[] = [];
    await mkdir(FOLDERS.downloads, { recursive: true });
    for (const src of srcs) {
      const s = await phoneStat(src);
      await checkRoom(FOLDERS.downloads, s.size);
      const path = await savePulled(await pullToCache(src), FOLDERS.downloads, s.name, s.mtime);
      record({ dir: "to-pc", via: "upload", name: basename(path), size: s.size, device: ph.deviceId, deviceName: ph.name, path });
      saved.push(basename(path));
    }
    const root = cfg.roots.find((r) => resolve(r.path) === resolve(FOLDERS.downloads));
    sendJson(res, 200, { saved, link: root ? `#/pc/${root.id}` : null });
  }),

  "POST /api/phone/send": async (req, res) => {
    const { id, dir } = await outboxPrepare();
    try {
      const names = await receiveUpload(req, dir);
      let gallery = 0;
      for (const name of names) {
        const r = await ask<{ gallery?: boolean }>("download", { url: `/api/outbox/${id}/${encodeURIComponent(name)}`, name }, 30 * 60_000);
        if (r?.gallery) gallery++;
        const ph = currentPhone();
        const size = (await stat(join(dir, name)).catch(() => null))?.size ?? 0;
        record({ dir: "to-phone", via: "send", name, size, device: ph.deviceId, deviceName: ph.name });
      }
      if (names.length) {
        notify({
          to: "phone",
          kind: "file",
          title: `${cfg.deviceName} t'a envoyé ${plural(names.length, "fichier", "fichiers")}`,
          body: gallery ? `${plural(gallery, "photo ou vidéo", "photos ou vidéos")} dans Photos › Dualo` : "Dans Fichiers › Dualo › Reçus du PC",
        });
      }
      sendJson(res, 200, { saved: names, gallery });
    } finally {
      await outboxClear(id);
    }
  },

  // ----- notifications (the PC sees its own feed, phones see theirs) -----
  "GET /api/notifications": (req, res, url) => {
    sendJson(res, 200, feed(isLocal(req) ? "pc" : "phone", Number(url.searchParams.get("since")) || 0));
  },
  "POST /api/notifications/read": async (req, res) => {
    const { upTo } = await readJson<{ upTo?: number }>(req);
    markRead(isLocal(req) ? "pc" : "phone", upTo);
    sendJson(res, 200, { ok: true });
  },
  "POST /api/notifications/clear": (req, res) => {
    clearFeed(isLocal(req) ? "pc" : "phone");
    sendJson(res, 200, { ok: true });
  },
  "GET /api/winnotify/apps": localOnly((_req, res) => sendJson(res, 200, winApps())),
  "POST /api/winnotify/apps": localOnly(async (req, res) => {
    const { id, enabled } = await readJson<{ id: string; enabled: boolean }>(req);
    setWinApp(String(id), Boolean(enabled));
    sendJson(res, 200, winApps());
  }),

  // ----- iPhone screen on the PC (AirPlay) -----
  "GET /api/airplay/status": (_req, res) => sendJson(res, 200, airplayStatus()),
  "POST /api/airplay/start": localOnly((_req, res) => {
    ensureReceiver();
    sendJson(res, 200, airplayStatus());
  }),
  "POST /api/airplay/record": localOnly(async (req, res) => {
    const { on } = await readJson<{ on: boolean }>(req);
    if (on) {
      startRecording();
      sendJson(res, 200, { recording: true });
    } else {
      const file = await stopRecording();
      if (file) {
        const usual = join(FOLDERS.videos, "Dualo");
        await mkdir(usual, { recursive: true });
        saving = saveAs(file, cfg.videoDir && existsSync(cfg.videoDir) ? cfg.videoDir : usual, usual).then((r) => {
          if (r.chosen) {
            cfg.videoDir = dirname(r.path);
            saveConfig(cfg);
          }
          notify({ to: "pc", kind: "file", title: "Enregistrement du téléphone prêt", body: r.path });
          return r;
        });
        saving.catch((e) => console.warn(`[vidéo] ${(e as Error).message}`));
      }
      sendJson(res, 200, { recording: false, saving: Boolean(file) });
    }
  }),
  /** Answers once the user has said where the last video goes. */
  "GET /api/airplay/saved": localOnly(async (_req, res) => {
    if (!saving) throw new HttpError(404, "Aucune vidéo");
    sendJson(res, 200, await saving);
  }),

  // ----- Android screen on the PC (scrcpy) -----
  "GET /api/android": localOnly((_req, res) => sendJson(res, 200, androidStatus())),
  "POST /api/android/start": localOnly(async (req, res) => {
    const { serial } = await readJson<{ serial?: string }>(req);
    await startAndroid(serial ? String(serial) : undefined).catch((e: Error) => {
      throw new HttpError(409, e.message);
    });
    sendJson(res, 200, androidStatus());
  }),
  "POST /api/android/stop": localOnly((_req, res) => {
    stopAndroid();
    sendJson(res, 200, androidStatus());
  }),
  "POST /api/android/pair": localOnly(async (req, res) => {
    const { on } = await readJson<{ on: boolean }>(req);
    if (!on) stopPairing();
    const code = on ? startPairing() : "";
    sendJson(res, 200, { qr: code ? await QRCode.toString(code, { type: "svg", margin: 0, errorCorrectionLevel: "M" }) : "" });
  }),

  // ----- PC only -----
  "GET /api/pairing": localOnly(async (_req, res) => {
    await networkReady;
    prepareMetro();
    const { code, expires } = pairingCode();
    const urls = pairingUrls(code);
    const ip = lanAddresses()[0];
    const svg = (text: string) => QRCode.toString(text, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
    const app = ip ? expoLink(ip, cfg.port, code) : null;
    sendJson(res, 200, {
      code,
      expires,
      address: ip ? `${ip}:${cfg.port}` : null,
      urls,
      qr: urls[0] ? await svg(urls[0]) : null,
      appLink: app,
      appQr: app ? await svg(app) : null,
      metro: metroState(),
      port: cfg.port,
    });
  }),

  "POST /api/pairing/renew": localOnly((_req, res) => {
    renewCode();
    sendJson(res, 200, pairingCode());
  }),

  "POST /api/pairing/reset": localOnly((_req, res) => {
    revokeAll();
    sendJson(res, 200, { ok: true });
  }),

  // A device asks to be paired (code from the PC screen); the PC must approve.
  "POST /api/pair/claim": async (req, res) => {
    const body = await readJson<{ code?: string; name?: string; model?: string; kind?: string; client?: string; os?: string; password?: string }>(req);
    if (typeof body.password === "string") {
      if (!viaTunnel(req)) throw new HttpError(403, "Le mot de passe ne sert que par l'adresse hors domicile.");
      const r = await claimWithPassword(body, ipOf(req));
      notify({ to: "pc", kind: "pair", device: r.name, title: `${r.name} s'est relié avec ton mot de passe`, body: "Ce n'est pas toi ? Déconnecte-le dans Appareils, puis change le mot de passe.", link: "#/devices" });
      return sendJson(res, 200, { request: r.id });
    }
    const r = claim(body, ipOf(req));
    notify({ to: "pc", kind: "pair", device: r.name, title: "Nouvel appareil", body: `« ${r.name} » veut se connecter à ce PC.`, link: "#/devices" });
    sendJson(res, 200, { request: r.id });
  },

  "GET /api/pair/wait": async (_req, res, url) => {
    const out = await waitForAnswer(url.searchParams.get("id") ?? "");
    const headers: Record<string, string> = {};
    // Safari (no app): the approval also logs the browser in.
    if (out.token) headers["set-cookie"] = cookie(out.token);
    const body = JSON.stringify(out);
    res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers });
    res.end(body);
  },

  "GET /api/pair/pending": localOnly((_req, res) => sendJson(res, 200, pendingRequests())),

  "POST /api/pair/answer": localOnly(async (req, res) => {
    const { id, approve } = await readJson<{ id: string; approve: boolean }>(req);
    const d = answer(id, Boolean(approve));
    sendJson(res, 200, { ok: true, device: d ? { id: d.id, name: d.name } : null });
  }),

  // ----- paired devices -----
  "GET /api/devices": localOnly((_req, res) => {
    const remote = remoteStatus();
    sendJson(
      res,
      200,
      deviceLines().map(({ links, ...d }) => {
        const piloting = (id: string) => remote.devices?.includes(id) ?? false;
        return {
          ...d,
          phoneOnline: links.some((l) => isPhoneOnline(l.id)),
          piloting: links.some((l) => piloting(l.id)),
          // Here right now: the app holds a line open, a browser asks for news every few seconds.
          links: links.map((l) => ({ ...l, live: l.browser ? piloting(l.id) || Date.now() - l.lastSeen < 60_000 : isPhoneOnline(l.id) })),
        };
      }),
    );
  }),

  "POST /api/devices/rename": localOnly(async (req, res) => {
    const { id, name } = await readJson<{ id: string; name: string }>(req);
    const d = renameDevice(id, name ?? "");
    sendJson(res, 200, { id: d.id, name: d.name });
  }),

  "POST /api/devices/revoke": localOnly(async (req, res) => {
    const { id } = await readJson<{ id: string }>(req);
    revokeDevice(id);
    sendJson(res, 200, { ok: true });
  }),

  /** Who am I (for a paired device): its name as set on the PC. */
  "GET /api/me": (req, res, url) => {
    const d = deviceOf(req, url);
    sendJson(res, 200, d ? { id: d.id, name: d.name, kind: d.kind, remoteUrl: tunnelUrl(), hosts: lanHosts() } : { id: null, name: cfg.deviceName, kind: "pc" });
  },

  "POST /api/settings/name": localOnly(async (req, res) => {
    const { name } = await readJson<{ name: string }>(req);
    const clean = String(name ?? "").replace(/[\x00-\x1f]/g, "").trim().slice(0, 40);
    if (!clean) throw new HttpError(400, "Nom vide");
    cfg.deviceName = clean;
    saveConfig(cfg);
    sendJson(res, 200, { deviceName: cfg.deviceName });
  }),

  // ----- shared clipboard -----
  "GET /api/clipboard": async (_req, res) => {
    await refreshPcClipboard();
    sendJson(res, 200, clipboardState());
  },
  /**
   * Put something into the PC clipboard: text, an image or any file (raw body, type from
   * Content-Type or sniffed). Used by the iPhone app, the iPhone "Back Tap" shortcut and the
   * web page. JSON {text} is accepted too.
   */
  "POST /api/clipboard": async (req, res, url) => {
    if (cfg.clipboard === false) throw new HttpError(403, "Presse-papiers partagé désactivé");
    const d = deviceOf(req, url);
    const from = d?.name ?? (isLocal(req) ? cfg.deviceName : "Navigateur");
    let body = await readRaw(req, 300 * 1024 * 1024);
    let type = String(req.headers["content-type"] ?? "");
    let name = decodeURIComponent(String(req.headers["x-name"] ?? url.searchParams.get("name") ?? ""));
    if (type.startsWith("application/json")) {
      const j = JSON.parse(body.toString("utf8") || "{}") as { text?: string; image?: string; data?: string; name?: string; type?: string };
      if (typeof j.text === "string") {
        body = Buffer.from(j.text, "utf8");
        type = "text/plain";
      } else if (j.image || j.data) {
        body = Buffer.from(String(j.image ?? j.data), "base64");
        type = j.type ?? (j.image ? "image/png" : "");
        name = j.name ?? name;
      }
    }
    if (!body.length) throw new HttpError(400, "Presse-papiers vide");
    const r = await receiveFromPhone(body, type, name, from, d?.id ?? "");
    if (r.kind === "text") broadcast({ type: "clip", kind: "text", text: body.toString("utf8").slice(0, 100_000), from }, d?.id);
    sendJson(res, 200, { ...clipboardState(), received: r.kind });
  },
  "POST /api/settings/clipboard": localOnly(async (req, res) => {
    const { enabled } = await readJson<{ enabled: boolean }>(req);
    cfg.clipboard = Boolean(enabled);
    saveConfig(cfg);
    sendJson(res, 200, clipboardState());
  }),

  // ----- media remote (any paired device) -----
  "GET /api/player": async (_req, res) => sendJson(res, 200, await playerState()),
  "POST /api/player": async (req, res) => {
    const { action, value } = await readJson<{ action: string; value?: number }>(req);
    sendJson(res, 200, await playerAction(String(action ?? ""), typeof value === "number" ? value : undefined));
  },
  "GET /api/player/thumb": async (req, res) => {
    if (!existsSync(THUMB_FILE)) throw new HttpError(404, "Pas de pochette");
    await serveFile(req, res, THUMB_FILE, { cache: "no-cache" });
  },

  // ----- transfer history -----
  "GET /api/history": (_req, res, url) => {
    const p = url.searchParams;
    sendJson(res, 200, search({
      q: p.get("q") ?? undefined,
      dir: p.get("dir") ?? undefined,
      device: p.get("device") ?? undefined,
      kind: p.get("kind") ?? undefined,
      via: p.get("via") ?? undefined,
      before: Number(p.get("before")) || undefined,
      limit: Number(p.get("limit")) || undefined,
    }));
  },
  "GET /api/history/thumb": localOnly(async (req, res, url) => {
    const t = getTransfer(Number(url.searchParams.get("id")));
    if (!t?.path || !existsSync(t.path) || (t.kind !== "image" && t.kind !== "video")) throw new HttpError(404, "Pas d'aperçu");
    await serveFile(req, res, await thumbnail(t.path), { cache: "private, max-age=86400" });
  }),
  "POST /api/history/clear": localOnly((_req, res) => {
    clearHistory();
    sendJson(res, 200, { ok: true });
  }),
  /** Show a transferred file in Explorer (PC only). */
  "POST /api/history/reveal": localOnly(async (req, res) => {
    const { id } = await readJson<{ id: number }>(req);
    const t = getTransfer(Number(id));
    if (!t?.path || !existsSync(t.path)) throw new HttpError(404, "Ce fichier n'est plus à cet endroit");
    if (!IS_WIN) reveal(t.path);
    else spawn("explorer.exe", [`/select,${t.path}`], { detached: true, stdio: "ignore" }).unref();
    sendJson(res, 200, { ok: true });
  }),

  // ----- "Prépare ton PC" (PC only): the parts of Dualo the user chooses -----
  "GET /api/components": localOnly(async (_req, res) => sendJson(res, 200, { components: await listComponents() })),
  "GET /api/components/job": localOnly((_req, res) => sendJson(res, 200, setupJob())),
  "POST /api/components/install": localOnly(async (req, res) => {
    installComponents((await readJson<{ ids?: unknown }>(req)).ids);
    sendJson(res, 200, setupJob());
  }),
  "POST /api/components/remove": localOnly(async (req, res) => {
    removeComponent((await readJson<{ id?: unknown }>(req)).id);
    sendJson(res, 200, setupJob());
  }),

  // ----- Windows firewall (PC only): one button adds the rules Dualo needs -----
  "GET /api/firewall": localOnly(async (_req, res, url) => sendJson(res, 200, { missing: await firewallMissing(url.searchParams.get("force") === "1") })),
  "POST /api/firewall/allow": localOnly(async (_req, res) => sendJson(res, 200, { missing: await firewallAllow() })),

  // ----- quick commands (any paired device runs them; only the PC edits them) -----
  "GET /api/actions": (_req, res) => sendJson(res, 200, listActions()),
  "POST /api/actions/run": async (req, res, url) => {
    const { id } = await readJson<{ id: string }>(req);
    const d = deviceOf(req, url);
    runAction(String(id ?? ""), d?.name ?? (isLocal(req) ? cfg.deviceName : "Un appareil"));
    sendJson(res, 200, { ok: true });
  },
  /** Open a link on the PC: JSON {url}, or the raw text the iOS Shortcut sends (share sheet). */
  "POST /api/openurl": async (req, res, url) => {
    const body = await readRaw(req, 64 * 1024);
    let text = body.toString("utf8");
    if (String(req.headers["content-type"] ?? "").startsWith("application/json")) {
      try {
        text = String((JSON.parse(text) as { url?: string }).url ?? "");
      } catch {
        /* raw text then */
      }
    }
    const d = deviceOf(req, url);
    sendJson(res, 200, { opened: openUrl(text, d?.name ?? (isLocal(req) ? cfg.deviceName : "un appareil")) });
  },
  /** Dictation: write text where the cursor is on the PC. */
  "POST /api/type": async (req, res) => {
    const { text, backspaces } = await readJson<{ text?: string; backspaces?: number }>(req, 256 * 1024);
    typeText(String(text ?? ""), Number(backspaces) || 0);
    sendJson(res, 200, { ok: true });
  },
  "GET /api/dynamiclock": localOnly((_req, res) => sendJson(res, 200, dynamicLock())),
  "POST /api/dynamiclock": localOnly(async (req, res) => {
    const { enabled } = await readJson<{ enabled: boolean }>(req);
    sendJson(res, 200, setDynamicLock(Boolean(enabled)));
  }),
  "GET /api/camera": (_req, res) => sendJson(res, 200, { ...cameraStatus(), webcam: webcamStatus() }),
  /** A phone starts filming (cam.html): its WebRTC offer, answered at once. */
  "POST /api/camera/offer": async (req, res, url) => {
    const { sdp, facing } = await readJson<{ sdp: string; facing?: string }>(req);
    if (typeof sdp !== "string" || !sdp.startsWith("v=0")) throw new HttpError(400, "Offre invalide");
    if (!(await hasFfmpeg())) throw new HttpError(503, "Il manque ffmpeg sur le PC : ouvre Dualo sur le PC, puis Réglages › Composants, et installe « Écran du PC et vidéos ».");
    sendJson(res, 200, await startCamera(sdp, deviceOf(req, url)?.name ?? "Téléphone", facing === "user" ? "user" : "environment", viaTunnel(req)));
  },
  "POST /api/camera/stop": async (req, res) => {
    stopCamera(String((await readJson<{ id: string }>(req)).id));
    sendJson(res, 200, { ok: true });
  },
  /** For the "Dualo" webcam (asked by Windows' camera service, on this PC only): latest JPEG. */
  "GET /api/camera/frame": localOnly((_req, res) => {
    const jpeg = latestFrame();
    if (!jpeg) {
      res.writeHead(204, { "cache-control": "no-store" });
      res.end();
      return;
    }
    res.writeHead(200, { "content-type": "image/jpeg", "content-length": jpeg.length, "cache-control": "no-store" });
    res.end(jpeg);
  }),
  "POST /api/webcam/install": localOnly(async (_req, res) => sendJson(res, 200, await installWebcam())),
  "GET /api/ring": (_req, res) => sendJson(res, 200, { pc: pcRinging() }),
  "POST /api/ring/stop": async (_req, res) => {
    await stopPc();
    sendJson(res, 200, { pc: false });
  },
  /** PC only: make a phone ring (?device=…, or every connected phone). */
  "POST /api/ring/phone": localOnly(async (_req, res, url) => {
    const ok = ringPhone(url.searchParams.get("device"), cfg.deviceName);
    if (!ok) throw new HttpError(503, "Ce téléphone n'est pas connecté : l'app Dualo doit être ouverte.");
    sendJson(res, 200, { ok });
  }),
  "POST /api/actions": localOnly(async (req, res) => {
    sendJson(res, 200, saveAction(await readJson(req)));
  }),
  "POST /api/actions/delete": localOnly(async (req, res) => {
    const { id } = await readJson<{ id: string }>(req);
    sendJson(res, 200, deleteAction(String(id ?? "")));
  }),

  // ----- access from outside home (PC only to switch; phones read the address in /api/me) -----
  "GET /api/remoteaccess": localOnly((_req, res) => sendJson(res, 200, tunnelStatus())),
  "POST /api/remoteaccess": localOnly(async (req, res) => {
    const { enabled } = await readJson<{ enabled: boolean }>(req);
    setRemoteAccess(Boolean(enabled));
    sendJson(res, 200, tunnelStatus());
  }),

  "POST /api/remoteaccess/password": localOnly(async (req, res) => {
    const { password } = await readJson<{ password: string }>(req);
    await setAwayPassword(String(password ?? ""));
    sendJson(res, 200, tunnelStatus());
  }),

  // ----- iPhone notifications over Bluetooth (PC only) -----
  "GET /api/iphonenotify": localOnly((_req, res) => sendJson(res, 200, { status: ancsStatus(), apps: ancsApps() })),
  "POST /api/iphonenotify": localOnly(async (req, res) => {
    const { enabled, app, on } = await readJson<{ enabled?: boolean; app?: string; on?: boolean }>(req);
    if (typeof enabled === "boolean") setAncsEnabled(enabled);
    if (app && typeof on === "boolean") setAncsApp(String(app), on);
    sendJson(res, 200, { status: ancsStatus(), apps: ancsApps() });
  }),

  "GET /api/screens": localOnly(async (_req, res) => sendJson(res, 200, await listScreens())),
  "POST /api/screens/rename": localOnly(async (req, res) => {
    const { id, name } = await readJson<{ id: string; name: string }>(req);
    renameScreen(String(id ?? ""), String(name ?? ""));
    sendJson(res, 200, await listScreens());
  }),

  "GET /api/remote/status": (_req, res) => sendJson(res, 200, remoteStatus()),

  /** The phone would like to see the PC's screen: only someone at the PC can say yes. */
  "POST /api/remote/ask": (req, res, url) => {
    const from = deviceOf(req, url);
    if (from && cfg.remoteControl === false && Date.now() - (asked.get(from.id) ?? 0) > 10_000) {
      asked.set(from.id, Date.now());
      askRemote(from.name);
      notify({ to: "pc", kind: "remote", device: from.name, title: `${from.name} voudrait piloter ce PC`, body: "Pour l'accepter : Dualo › Réglages › Pilotage.", link: "#/settings" });
    }
    sendJson(res, 200, remoteStatus());
  },

  "POST /api/settings/remote": localOnly(async (req, res) => {
    const { enabled } = await readJson<{ enabled: boolean }>(req);
    cfg.remoteControl = Boolean(enabled);
    cfg.remoteChosen = true;
    askRemote(null);
    saveConfig(cfg);
    if (!cfg.remoteControl) stopRemote();
    sendJson(res, 200, remoteStatus());
  }),

  "GET /api/settings": localOnly((_req, res) => {
    sendJson(res, 200, {
      remoteControl: cfg.remoteControl !== false,
      clipboard: cfg.clipboard !== false,
      roots: cfg.roots,
      autostart: autostartEnabled(),
      port: cfg.port,
      deviceName: cfg.deviceName,
      addresses: lanAddresses(),
    });
  }),

  "POST /api/settings/roots": localOnly(async (req, res) => {
    const body = await readJson<{ name?: string; path?: string }>(req);
    const path = normalize(resolve(String(body.path ?? "")));
    const s = await stat(path).catch(() => null);
    if (!s?.isDirectory()) throw new HttpError(400, "Ce dossier n'existe pas");
    if (cfg.roots.some((r) => normalize(r.path).toLowerCase() === path.toLowerCase())) {
      throw new HttpError(409, "Ce dossier est déjà partagé");
    }
    const name = (body.name ?? "").trim() || path.split(/[\\/]/).filter(Boolean).pop() || path;
    cfg.roots.push({ id: Math.random().toString(36).slice(2, 10), name: name.slice(0, 60), path });
    saveConfig(cfg);
    sendJson(res, 200, { roots: cfg.roots });
  }),

  "DELETE /api/settings/roots": localOnly((_req, res, url) => {
    const id = url.searchParams.get("id");
    cfg.roots = cfg.roots.filter((r) => r.id !== id);
    saveConfig(cfg);
    sendJson(res, 200, { roots: cfg.roots });
  }),

  "POST /api/settings/autostart": localOnly(async (req, res) => {
    const { enabled } = await readJson<{ enabled: boolean }>(req);
    setAutostart(Boolean(enabled));
    cfg.autostart = Boolean(enabled);
    saveConfig(cfg);
    sendJson(res, 200, { autostart: autostartEnabled() });
  }),

  "GET /api/browse": localOnly((_req, res, url) => {
    const path = url.searchParams.get("path");
    if (!path) return sendJson(res, 200, { path: null, parent: null, dirs: listDrives() });
    try {
      const abs = resolve(path);
      const parentPath = resolve(abs, "..");
      sendJson(res, 200, { path: abs, parent: parentPath === abs ? null : parentPath, dirs: listSubdirs(abs) });
    } catch {
      throw new HttpError(403, "Impossible d'ouvrir ce dossier");
    }
  }),

  "GET /api/busy": localOnly((_req, res) => sendJson(res, 200, { busy: answering > 1 })),
  "POST /api/quit": localOnly((_req, res) => {
    sendJson(res, 200, { ok: true });
    setTimeout(shutdown, 100);
  }),
};

async function serveStatic(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  if (!existsSync(join(PUBLIC, "index.html"))) {
    res.writeHead(503, { "content-type": "text/plain; charset=utf-8" });
    res.end("Interface non construite. Lance « npm run build » dans le dossier dualo.");
    return;
  }
  const rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
  const abs = resolve(PUBLIC, rel);
  if (rel && abs.startsWith(PUBLIC) && existsSync(abs) && (await stat(abs)).isFile()) {
    const immutable = rel.startsWith("assets/");
    const type = rel.endsWith(".html") ? "text/html; charset=utf-8" : undefined;
    return serveFile(req, res, abs, { cache: immutable ? "public, max-age=31536000, immutable" : "no-cache", type });
  }
  return serveFile(req, res, join(PUBLIC, "index.html"), { cache: "no-cache", type: "text/html; charset=utf-8" });
}

/** Requests being answered: the app does not free its closed window while a file is still going through. */
let answering = 0;
const server = createServer(async (req, res) => {
  answering++;
  res.once("close", () => answering--);
  const url = new URL(req.url ?? "/", "http://dualo.local");
  try {
    // Pairing link from the QR code: store the secret in a long-lived cookie.
    if (url.pathname === "/pair") {
      const headers: Record<string, string> = { "cache-control": "no-store" };
      const code = (url.searchParams.get("code") ?? "").replace(/\D/g, "").slice(0, 6);
      const t = url.searchParams.get("token") ?? "";
      if (code) {
        // QR code scanned with the camera: ask for the PC's approval on the join page.
        headers.location = `/#/join/${code}`;
      } else if (t && deviceByToken(t)) {
        // A paired app opening its web view (or the phone's browser): log it in with the device's
        // secret, then go to the page asked for (?next=#/camera…).
        const next = url.searchParams.get("next") ?? "";
        headers.location = /^(#\/[a-z]+|cam\.html)$/.test(next) ? `/${next}` : "/";
        headers["set-cookie"] = cookie(t);
      } else {
        headers.location = "/#/unpaired";
      }
      res.writeHead(302, headers);
      res.end();
      return;
    }

    if (url.pathname.startsWith("/api/")) {
      const open = url.pathname === "/api/status" || url.pathname === "/api/hello" || url.pathname === "/api/pair/claim" || url.pathname === "/api/pair/wait";
      if (!open && !isAuthorized(req, url)) throw new HttpError(401, "Appareil non connecté : scanne le QR code affiché sur ton PC");

      const hls = /^\/api\/hls\/([a-f0-9]{20})\/(index\.m3u8|seg\d{5}\.ts)$/.exec(url.pathname);
      if (hls && req.method === "GET") {
        const file = join(hlsDir(hls[1]), hls[2]);
        return await serveFile(req, res, file, { cache: hls[2].endsWith(".ts") ? "private, max-age=86400" : "no-cache" });
      }
      const clip = /^\/api\/clipboard\/file\/([0-9a-f-]{36})$/.exec(url.pathname);
      if (clip && req.method === "GET") {
        const f = clipFile(clip[1]);
        if (!f) throw new HttpError(404, "Plus disponible");
        return await serveFile(req, res, f, { download: true });
      }
      const out = /^\/api\/outbox\/([0-9a-f-]{36})\/([^/]+)$/.exec(url.pathname);
      if (out && req.method === "GET") {
        return await serveFile(req, res, outboxPath(out[1], decodeURIComponent(out[2])), { download: true });
      }
      const route = routes[`${req.method} ${url.pathname}`];
      if (!route) throw new HttpError(404, "Route inconnue");
      if (url.pathname.startsWith("/api/phone/")) {
        return await withPhone(url.searchParams.get("device"), () => route(req, res, url));
      }
      return await route(req, res, url);
    }

    if (req.method !== "GET" && req.method !== "HEAD") throw new HttpError(405, "Méthode non permise");
    await serveStatic(req, res, url);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    if (res.headersSent) {
      res.destroy();
      return;
    }
    sendJson(res, status, { error: e instanceof HttpError ? e.message : "Erreur interne de l'agent" });
  }
});

server.requestTimeout = 0; // uploads and long videos
server.on("upgrade", (req, sock, head) => {
  if (!handleRemoteUpgrade(req, sock, head) && !handleAirplayUpgrade(req, sock, head) && !handleLaserUpgrade(req, sock, head) && !handleCameraUpgrade(req, sock, head)) handleUpgrade(req, sock, head);
});
server.headersTimeout = 30_000;

function shutdown(): void {
  stopRemote();
  stopWebcam();
  stopLinuxNotify();
  stopLaser();
  stopTunnel();
  stopAncs();
  stopReceiver();
  void shutAndroid();
  stopPlayer();
  stopMetro();
  stopAllTranscodes();
  stopTray();
  server.close();
  setTimeout(() => process.exit(0), 300).unref();
}
// A full disk must not bring Dualo down: what could not be written is lost, the rest goes on.
process.on("uncaughtException", (e: NodeJS.ErrnoException) => {
  console.error(e);
  if (e.code !== "ENOSPC") process.exit(1);
});
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

server.on("error", async (err: NodeJS.ErrnoException) => {
  if (err.code !== "EADDRINUSE") throw err;
  // Already running? Then just open it.
  try {
    const r = await fetch(`http://127.0.0.1:${cfg.port}/api/status`);
    const j = (await r.json()) as { app?: string };
    if (j.app === "dualo") {
      if (!args.has("--autostart")) openInBrowser(`http://localhost:${cfg.port}`);
      console.log("Dualo tourne déjà.");
      process.exit(0);
    }
  } catch {
    /* something else holds the port */
  }
  console.error(`Le port ${cfg.port} est déjà utilisé par un autre programme. Change "port" dans ${join(CONFIG_DIR, "config.json")}.`);
  process.exit(1);
});

startClipboard();
// A phone is here: get the remote control ready, so that it opens at once.
let phonesHere = 0;
onPhoneChange(() => {
  const n = phoneStatus().phones?.length ?? 0;
  if (n > phonesHere) warmRemote();
  phonesHere = n;
});
startAncs();
startWebcam();
server.listen(cfg.port, "0.0.0.0", () => {
  cleanCache();
  cleanComponents();
  void updateComponents();
  const lan = lanAddresses();
  console.log(`Dualo ${VERSION} — http://localhost:${cfg.port}`);
  for (const ip of lan) console.log(`  sur le réseau : http://${ip}:${cfg.port}`);
  if (!args.has("--no-tray")) startTray(cfg.port, firstRun);
  startTunnel(server);
  if (!args.has("--no-metro")) {
    networkReady.then(() => openMetroGate(lanAddresses()[0]));
    // At Windows startup the Wi-Fi often connects after Dualo: look again every 20 s, so that
    // Expo Go is always given the address the PC has now.
    setInterval(async () => {
      await detectRoutedAddresses();
      setMetroHost(lanAddresses()[0]);
    }, 20_000).unref();
  }
  if (!args.has("--autostart") && !args.has("--no-open")) openInBrowser(`http://localhost:${cfg.port}${firstRun ? "/#/pair" : ""}`);
});
