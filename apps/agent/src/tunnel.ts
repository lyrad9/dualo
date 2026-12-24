import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { setTunnelPort } from "./auth.ts";
import { lanAddresses } from "./auth.ts";
import { loadConfig, saveConfig } from "./config.ts";
import { hasAwayPassword } from "./devices.ts";
import { notify } from "./notify.ts";
import { broadcast, onPhoneChange } from "./phone.ts";
import { bundled, onPath } from "./platform.ts";

/**
 * Access from outside home (4G, another Wi-Fi): an encrypted Cloudflare "quick tunnel"
 * (cloudflared, free, no account) gives a https://….trycloudflare.com address.
 * It reaches Dualo through its own local port (TUNNEL_PORT), so every request coming that way is
 * treated as coming from the Internet (device key required, PC-only pages closed; see auth.ts).
 * The address changes each time the tunnel starts: connected phones get the new one at once.
 */

export const TUNNEL_PORT = Number(process.env.DUALO_TUNNEL_PORT) || 4749;

const findBinary = () => process.env.DUALO_CLOUDFLARED || bundled("cloudflared", "cloudflared") || onPath("cloudflared") || "cloudflared";
let BINARY = findBinary();

type State = "off" | "starting" | "on" | "error" | "missing";
let state: State = "off";
let url = "";
let detail = "";
let proc: ChildProcess | null = null;
let gate: Server | null = null;
let retry: NodeJS.Timeout | null = null;
let failures = 0;

export function tunnelStatus() {
  return { enabled: loadConfig().remoteAccess === true, state, url, detail, available: existsSync(BINARY), password: hasAwayPassword() };
}

/** The Internet address, for phones (empty when off). */
export function tunnelUrl(): string {
  return state === "on" ? url : "";
}

/** The local door the tunnel goes through: same Dualo, but everything counts as remote. */
function openGate(main: Server): void {
  if (gate) return;
  gate = createServer((req, res) => main.emit("request", req, res));
  gate.on("upgrade", (req, sock, head) => main.emit("upgrade", req, sock, head));
  gate.requestTimeout = 0;
  gate.listen(TUNNEL_PORT, "127.0.0.1");
  gate.on("error", (e) => {
    state = "error";
    detail = `Port ${TUNNEL_PORT} indisponible : ${e.message}`;
  });
  setTunnelPort(TUNNEL_PORT);
}

let mainServer: Server | null = null;

/** Every address this PC can be reached at: the phones try them all. */
export const lanHosts = () => lanAddresses().map((ip) => `${ip}:${loadConfig().port}`);
const tellPhones = () => broadcast({ type: "tunnel", url: tunnelUrl(), hosts: lanHosts() });

export function startTunnel(main: Server): void {
  mainServer = main;
  if (loadConfig().remoteAccess !== true || proc) return;
  if (!existsSync(BINARY)) {
    state = "missing";
    detail = "Le programme du tunnel (cloudflared) n'est pas installé : ajoute-le dans Réglages › Composants.";
    return;
  }
  openGate(main);
  state = "starting";
  url = "";
  detail = "";
  const child = spawn(BINARY, ["tunnel", "--no-autoupdate", "--url", `http://127.0.0.1:${TUNNEL_PORT}`], {
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  proc = child;
  const onOut = (d: Buffer) => {
    const m = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/i.exec(d.toString());
    if (m && m[0] !== url) {
      url = m[0];
      state = "on";
      failures = 0;
      const cfg = loadConfig();
      cfg.remoteUrl = url;
      saveConfig(cfg);
      // Connected phones learn the new address right away.
      tellPhones();
      notify({ to: "pc", kind: "info", title: "Accès hors domicile actif", body: url });
    }
    if (/failed to request quick Tunnel|error="?dial/i.test(d.toString()) && state !== "on") detail = "Cloudflare ne répond pas (connexion Internet ?).";
  };
  child.stdout?.on("data", onOut);
  child.stderr?.on("data", onOut);
  child.on("exit", () => {
    proc = null;
    if (loadConfig().remoteAccess !== true) return;
    state = "error";
    url = "";
    failures++;
    detail ||= "Le tunnel s'est arrêté, nouvel essai…";
    // 10 s, 20 s, 40 s… up to 5 min
    retry = setTimeout(() => mainServer && startTunnel(mainServer), Math.min(300_000, 10_000 * 2 ** (failures - 1)));
    retry.unref();
  });
  child.on("error", (e) => {
    state = "error";
    detail = e.message;
  });
}

export function stopTunnel(): void {
  if (retry) clearTimeout(retry);
  retry = null;
  proc?.kill();
  proc = null;
  state = "off";
  url = "";
  detail = "";
}

/** cloudflared is about to be replaced or removed (false), or just was (true). */
export function restartTunnel(on: boolean): void {
  if (!on) return stopTunnel();
  BINARY = findBinary();
  if (mainServer) startTunnel(mainServer);
}

export function setRemoteAccess(on: boolean): void {
  const cfg = loadConfig();
  cfg.remoteAccess = on;
  saveConfig(cfg);
  if (on && mainServer) {
    failures = 0;
    startTunnel(mainServer);
  } else if (!on) stopTunnel();
}

// A phone that (re)connects gets the current address too.
onPhoneChange(tellPhones);
