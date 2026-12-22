import { execFile } from "node:child_process";
import type { IncomingMessage } from "node:http";
import { networkInterfaces } from "node:os";
import { parseCookies } from "./http.ts";
import type { Device } from "./config.ts";
import { deviceByToken, touchDevice } from "./devices.ts";
import { IS_WIN } from "./platform.ts";
import { routedInterface } from "./unix.ts";

export const COOKIE = "dualo_token";

/** Requests from this PC itself (the browser on the PC, the tray icon). */
/**
 * Internet access (Cloudflare tunnel) arrives on its own local port. Everything that comes in
 * through it is treated as remote, whatever its headers say: a device key is always required and
 * PC-only pages stay closed, even though the tunnel connects from 127.0.0.1.
 */
let tunnelPort = 0;
export function setTunnelPort(port: number): void {
  tunnelPort = port;
}
export function viaTunnel(req: IncomingMessage): boolean {
  return tunnelPort > 0 && req.socket.localPort === tunnelPort;
}

export function isLocal(req: IncomingMessage): boolean {
  if (viaTunnel(req)) return false;
  const a = req.socket.remoteAddress ?? "";
  return a === "127.0.0.1" || a === "::1" || a === "::ffff:127.0.0.1";
}

/** The real client address (behind the tunnel, Cloudflare gives it in a header). */
export function clientIp(req: IncomingMessage): string {
  if (viaTunnel(req)) return String(req.headers["cf-connecting-ip"] ?? "internet").split(",")[0].trim();
  return (req.socket.remoteAddress ?? "").replace(/^::ffff:/, "");
}

export function tokenOf(req: IncomingMessage, url: URL): string {
  return (
    parseCookies(req)[COOKIE] ||
    (req.headers["x-dualo-token"] as string | undefined) ||
    url.searchParams.get("t") ||
    ""
  );
}

/** The paired device behind a request (null for the PC itself or a stranger). */
export function deviceOf(req: IncomingMessage, url: URL): Device | null {
  const d = deviceByToken(tokenOf(req, url));
  if (d) touchDevice(d, clientIp(req));
  return d;
}

/** The PC is always trusted; other devices must present their own secret. */
export function isAuthorized(req: IncomingMessage, url: URL): boolean {
  return isLocal(req) || deviceOf(req, url) !== null;
}

// Interfaces that have a default gateway are the real network (Wi-Fi / Ethernet), not
// VirtualBox / Hyper-V adapters. Windows tells us which ones; ask once in the background.
let routed = new Set<string>();
export async function detectRoutedAddresses(): Promise<void> {
  if (!IS_WIN) {
    const list = networkInterfaces()[await routedInterface()] ?? [];
    routed = new Set(list.filter((ni) => ni.family === "IPv4").map((ni) => ni.address));
    return;
  }
  const ps =
    "Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } | " +
    "ForEach-Object { $_.IPv4Address.IPAddress }";
  return new Promise((done) =>
    execFile("powershell.exe", ["-NoProfile", "-Command", ps], { windowsHide: true, timeout: 15_000 }, (err, out) => {
      if (!err) routed = new Set(out.split(/\s+/).filter(Boolean));
      done();
    }),
  );
}

/** LAN IPv4 addresses, the routed (real network) ones first. */
export function lanAddresses(): string[] {
  const out: string[] = [];
  for (const [name, list] of Object.entries(networkInterfaces())) {
    for (const ni of list ?? []) {
      if (ni.family !== "IPv4" || ni.internal) continue;
      if (/vEthernet|VirtualBox|VMware|WSL|Hyper-V|Loopback|^(docker|br-|veth|virbr|vmnet|bridge|utun|tailscale|zt)/i.test(name)) continue;
      // Virtual adapters often have a plain name ("Ethernet 2"): their hardware address gives
      // them away (VirtualBox 08:00:27 / 0a:00:27, VMware 00:50:56 / 00:0c:29, Hyper-V 00:15:5d).
      if (/^(08:00:27|0a:00:27|00:50:56|00:0c:29|00:05:69|00:1c:14|00:15:5d)/i.test(ni.mac)) continue;
      out.push(ni.address);
    }
  }
  const rank = (ip: string) =>
    (routed.has(ip) ? 0 : 10) + (ip.startsWith("192.168.") ? 0 : ip.startsWith("10.") ? 1 : ip.startsWith("172.") ? 2 : 3);
  const sorted = out.sort((a, b) => rank(a) - rank(b));
  return routed.size ? sorted.filter((ip) => routed.has(ip)).concat(sorted.filter((ip) => !routed.has(ip))) : sorted;
}
