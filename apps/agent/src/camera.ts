import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { deviceOf, isAuthorized } from "./auth.ts";
import { notify } from "./notify.ts";
import { answerCamera, Decoder, isKeyPicture, type CameraLink } from "./rtc.ts";

/**
 * Phone camera → PC. The phone films (public/cam.html, in the app or in its browser) and sends the
 * video straight over the Wi-Fi: startCamera() answers its offer (rtc.ts). The PC's page
 * (/ws/camera?role=view) shows the pictures, and the "Dualo" virtual webcam (Teams, Meet, Zoom)
 * asks for the latest one (GET /api/camera/frame).
 *
 * From outside home, when no direct way exists (4G…), it sends its video through the tunnel
 * instead, over /ws/camera?role=send: H.264 pictures (or JPEG when the browser cannot compress video).
 * Each one is acknowledged ({t:"ack", n}), so the phone sees the delay grow and sends less at once.
 * Messages: text {t:"info", w, h, facing, device} from the sender; binary = one picture.
 */

type Peer = { ws: WebSocket; role: "send" | "view" };
const peers = new Set<Peer>();
let sender: Peer | null = null;
let info: { w: number; h: number; facing: string; device: string } | null = null;
let lastFrame: Buffer | null = null;
let lastAt = 0;
let link: (CameraLink & { id: string }) | null = null;

/** The latest frame for the "Dualo" webcam. While the phone is linked, a short cut keeps the last picture instead of the waiting screen. */
export function latestFrame(): Buffer | null {
  return lastFrame && Date.now() - lastAt < (link ? 10_000 : 2500) ? lastFrame : null;
}

export function cameraStatus() {
  return { live: (!!sender || !!link) && Date.now() - lastAt < 3000, info, viewers: [...peers].filter((p) => p.role === "view").length };
}

function gotFrame(jpeg: Buffer): void {
  lastFrame = jpeg;
  lastAt = Date.now();
  toViewers(jpeg);
}

let linkedBefore = { device: "", at: 0 };

/** A phone offers its camera: answer it. One camera at a time, the newest replaces the previous one. */
export async function startCamera(sdp: string, device: string, facing: string, away = false): Promise<{ sdp: string; id: string }> {
  const id = randomUUID();
  const { sdp: answer, link: made } = await answerCamera(
    sdp,
    (jpeg) => link?.id === id && gotFrame(jpeg),
    () => {
      if (link?.id !== id) return;
      link = null;
      linkedBefore = { device, at: Date.now() };
      toViewers(JSON.stringify({ t: "stopped" }));
    },
    away,
  );
  sender?.ws.close(4000, "Une autre caméra a pris le relais");
  const before = link;
  link = { ...made, id };
  before?.close();
  info = { w: 1280, h: 720, facing, device };
  toViewers(JSON.stringify({ t: "info", ...info }));
  // A link made again after a cut, or for the other camera, is not news.
  if (!before && !(linkedBefore.device === device && Date.now() - linkedBefore.at < 60_000))
    notify({ to: "pc", kind: "device", title: `Caméra de ${device} connectée`, body: "Elle s'affiche dans Dualo › Webcam.", link: "#/webcam" });
  return { sdp: answer, id };
}

export function stopCamera(id: string): void {
  if (link?.id === id) link.close();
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
    link?.close();
    sender = peer;
    notify({ to: "pc", kind: "device", title: `Caméra de ${name} connectée`, body: "Elle s'affiche dans Dualo › Webcam.", link: "#/webcam" });
  } else {
    if (info) ws.send(JSON.stringify({ t: "info", ...info }));
    if (lastFrame && Date.now() - lastAt < 3000) ws.send(lastFrame, { binary: true });
  }

  // ffmpeg can take seconds to start on a busy PC: do it while the phone gets ready.
  const open = () => new Decoder((jpeg) => peer === sender && gotFrame(jpeg), () => {});
  let decoder: Decoder | null = role === "send" ? open() : null;
  let taken = 0;
  let waitKey = true;
  let asked = 0;
  ws.on("message", (data, isBinary) => {
    if (peer !== sender) return;
    if (isBinary) {
      const picture = data as Buffer;
      ws.send(JSON.stringify({ t: "ack", n: ++taken }));
      if (picture[0] === 0xff) {
        // JPEG: nothing to decode.
        decoder?.close();
        decoder = null;
        return gotFrame(picture);
      }
      if (!decoder || decoder.closed) {
        decoder = open();
        waitKey = true;
      }
      const behind = decoder.behind;
      // Late, or just started: only a complete picture can be drawn next.
      if (behind || (waitKey && !isKeyPicture(picture))) {
        waitKey = true;
        if (!behind && Date.now() - asked > 500) {
          asked = Date.now();
          ws.send('{"t":"key"}');
        }
        return;
      }
      waitKey = false;
      decoder.write(picture);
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
  ws.on("error", () => ws.terminate()); // damaged data closes this link, not Dualo
  ws.on("close", () => {
    decoder?.close();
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
