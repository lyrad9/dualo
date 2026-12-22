import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { join } from "node:path";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { isAuthorized } from "./auth.ts";
import { features, HELPER as NATIVE, IS_WIN } from "./platform.ts";
import { AGENT_DIR } from "./system.ts";

/**
 * Laser pointer for presentations: the phone sends positions (fractions of the screen) over
 * /ws/laser, tray/laser.exe draws a red dot above everything (clicks go through it).
 * The overlay starts on the first position and stops after a minute without any.
 */

const [HELPER, ARGS] = IS_WIN ? [join(AGENT_DIR, "tray", "laser.exe"), []] : [NATIVE, ["laser"]];
let proc: ChildProcess | null = null;
let idle: NodeJS.Timeout | null = null;

function helper(): ChildProcess | null {
  if (proc && proc.exitCode === null) return proc;
  if (!features.laser || !existsSync(HELPER)) return null;
  proc = spawn(HELPER, ARGS, { windowsHide: true, stdio: ["pipe", "ignore", "ignore"] });
  proc.stdin?.on("error", () => {}); // it stopped meanwhile
  proc.on("error", () => (proc = null));
  proc.on("exit", () => (proc = null));
  return proc;
}

function send(line: string) {
  helper()?.stdin?.write(line + "\n");
  if (idle) clearTimeout(idle);
  idle = setTimeout(() => {
    proc?.stdin?.write("quit\n");
    proc = null;
  }, 60_000);
  idle.unref();
}

const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
wss.on("connection", (ws: WebSocket) => {
  ws.on("message", (data) => {
    // "x y" (0..1) to move, "hide" to hide
    const t = data.toString().trim();
    if (t === "hide") return send("hide");
    const [x, y] = t.split(" ").map(Number);
    if (Number.isFinite(x) && Number.isFinite(y)) send(`move ${x.toFixed(4)} ${y.toFixed(4)}`);
  });
  ws.on("close", () => send("hide"));
});

export function handleLaserUpgrade(req: IncomingMessage, sock: Duplex, head: Buffer): boolean {
  const url = new URL(req.url ?? "/", "http://dualo.local");
  if (url.pathname !== "/ws/laser") return false;
  if (!isAuthorized(req, url)) {
    sock.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    sock.destroy();
    return true;
  }
  wss.handleUpgrade(req, sock, head, (ws) => wss.emit("connection", ws, req));
  return true;
}

export function stopLaser(): void {
  proc?.stdin?.write("quit\n");
  proc = null;
}
