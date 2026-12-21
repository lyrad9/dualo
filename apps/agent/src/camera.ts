import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { deviceOf, isAuthorized } from "./auth.ts";
import { notify } from "./notify.ts";

/**
 * Phone camera → PC. The phone films in its browser (Chrome on Android, Safari on iPhone: the
 * camera needs an https page) and sends JPEG frames over /ws/camera?role=send. The PC's page
 * (/ws/camera?role=view) shows them, and the "Dualo" virtual webcam (Teams, Meet, Zoom) gets them
 * through onCameraFrame().
 *
 * Messages: text {t:"info", w, h, facing, device} from the sender; binary = one JPEG frame.
 */

type Peer = { ws: WebSocket; role: "send" | "view" };
const peers = new Set<Peer>();
let sender: Peer | null = null;
let info: { w: number; h: number; facing: string; device: string } | null = null;
let lastFrame: Buffer | null = null;
let lastAt = 0;
const frameListeners = new Set<(jpeg: Buffer) => void>();

/** The latest frame for the "Dualo" webcam (null when no phone has sent one for 2.5 s). */
export function latestFrame(): Buffer | null {
  return lastFrame && Date.now() - lastAt < 2500 ? lastFrame : null;
}

export function cameraStatus() {
  return { live: !!sender && Date.now() - lastAt < 3000, info, viewers: [...peers].filter((p) => p.role === "view").length };
}

/** For the virtual webcam: every JPEG frame received. */
export function onCameraFrame(fn: (jpeg: Buffer) => void): () => void {
  frameListeners.add(fn);
  return () => frameListeners.delete(fn);
}

function toViewers(data: Buffer | string) {
  for (const p of peers) {
    if (p.role !== "view" || p.ws.readyState !== p.ws.OPEN) continue;
    // A slow viewer skips frames instead of piling them up.
    if (typeof data !== "string" && p.ws.bufferedAmount > 1_500_000) continue;
    p.ws.send(data, { binary: typeof data !== "string" });
  }
}

const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024, perMessageDeflate: false });
wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
  const url = new URL(req.url ?? "/", "http://dualo.local");
  const role = url.searchParams.get("role") === "send" ? "send" : "view";
  const peer: Peer = { ws, role };
  peers.add(peer);
  const name = deviceOf(req, url)?.name ?? "Un téléphone";

  if (role === "send") {
    // One camera at a time: the newest replaces the previous one.
    if (sender) sender.ws.close(4000, "Une autre caméra a pris le relais");
    sender = peer;
    notify({ to: "pc", kind: "device", title: `Caméra de ${name} connectée`, body: "Elle s'affiche dans Dualo › Caméra du téléphone.", link: "#/webcam" });
  } else {
    if (info) ws.send(JSON.stringify({ t: "info", ...info }));
    if (lastFrame && Date.now() - lastAt < 3000) ws.send(lastFrame, { binary: true });
  }

  ws.on("message", (data, isBinary) => {
    if (peer !== sender) return;
    if (isBinary) {
      const jpeg = data as Buffer;
      lastFrame = jpeg;
      lastAt = Date.now();
      toViewers(jpeg);
      for (const fn of frameListeners) fn(jpeg);
      return;
    }
    try {
      const m = JSON.parse(data.toString()) as { t?: string; w?: number; h?: number; facing?: string };
      if (m.t === "info") {
        info = { w: Number(m.w) || 0, h: Number(m.h) || 0, facing: String(m.facing ?? ""), device: name };
        toViewers(JSON.stringify({ t: "info", ...info }));
      }
    } catch {
      /* ignore */
    }
  });
  ws.on("close", () => {
    peers.delete(peer);
    if (sender === peer) {
      sender = null;
      toViewers(JSON.stringify({ t: "stopped" }));
    }
  });
});

export function handleCameraUpgrade(req: IncomingMessage, sock: Duplex, head: Buffer): boolean {
  const url = new URL(req.url ?? "/", "http://dualo.local");
  if (url.pathname !== "/ws/camera") return false;
  if (!isAuthorized(req, url)) {
    sock.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    sock.destroy();
    return true;
  }
  wss.handleUpgrade(req, sock, head, (ws) => wss.emit("connection", ws, req));
  return true;
}
