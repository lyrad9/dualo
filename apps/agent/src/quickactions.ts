import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { HttpError } from "./http.ts";
import { loadConfig, saveConfig } from "./config.ts";
import { notify } from "./notify.ts";
import { IS_MAC, IS_WIN } from "./platform.ts";
import { sendInput } from "./remote.ts";
import * as unix from "./unix.ts";
import { pcRinging, ringPc, stopPc } from "./ring.ts";

/**
 * Quick commands: buttons on the phone that do something on the PC (lock it, sleep, shut down,
 * open a site or an app, run a command). The built-in ones are always there; the user adds their
 * own from the PC only (a phone can run them, never create or change them).
 */

export type ActionKind = "ring" | "lock" | "sleep" | "shutdown" | "restart" | "logoff" | "open" | "command";
export type QuickAction = { id: string; label: string; kind: ActionKind; value?: string; confirm?: boolean; builtin?: boolean };

const BUILTIN: QuickAction[] = [
  { id: "ring", label: "Faire sonner le PC", kind: "ring", builtin: true },
  { id: "lock", label: "Verrouiller", kind: "lock", builtin: true },
  { id: "sleep", label: "Mettre en veille", kind: "sleep", builtin: true, confirm: true },
  { id: "restart", label: "Redémarrer", kind: "restart", builtin: true, confirm: true },
  { id: "shutdown", label: "Éteindre", kind: "shutdown", builtin: true, confirm: true },
  { id: "logoff", label: "Fermer la session", kind: "logoff", builtin: true, confirm: true },
];

export function listActions(): QuickAction[] {
  return [...BUILTIN, ...(loadConfig().actions ?? [])];
}

/** PC only: add or replace a custom command. */
export function saveAction(a: { id?: string; label: string; kind: "open" | "command"; value: string; confirm?: boolean }): QuickAction[] {
  const label = String(a.label ?? "").replace(/[\x00-\x1f]/g, "").trim().slice(0, 40);
  const value = String(a.value ?? "").trim().slice(0, 2000);
  if (!label || !value) throw new HttpError(400, "Nom et contenu obligatoires");
  if (a.kind !== "open" && a.kind !== "command") throw new HttpError(400, "Type inconnu");
  const cfg = loadConfig();
  const list = cfg.actions ?? [];
  const id = a.id && list.some((x) => x.id === a.id) ? a.id : randomUUID().slice(0, 8);
  const item: QuickAction = { id, label, kind: a.kind, value, confirm: Boolean(a.confirm) };
  cfg.actions = [...list.filter((x) => x.id !== id), item];
  saveConfig(cfg);
  return listActions();
}

export function deleteAction(id: string): QuickAction[] {
  const cfg = loadConfig();
  cfg.actions = (cfg.actions ?? []).filter((x) => x.id !== id);
  saveConfig(cfg);
  return listActions();
}

function run(file: string, args: string[]) {
  spawn(file, args, { detached: true, stdio: "ignore", windowsHide: true }).unref();
}

function runUnix(a: QuickAction) {
  switch (a.kind) {
    case "lock":
      if (!IS_MAC) return unix.lockSession();
      // ⌃⌘Q, macOS's own shortcut to lock the screen.
      for (const k of ["17 down", "91 down", "81 tap", "91 up", "17 up"]) sendInput(`key ${k}`);
      return;
    case "sleep":
    case "restart":
    case "shutdown":
    case "logoff":
      return unix.power(a.kind);
    case "open":
      return unix.open(a.value ?? "");
    case "command":
      return unix.shell(a.value ?? "");
  }
}

/** Run a command for a device (its name goes in the PC's notification feed). */
export function runAction(id: string, who: string): void {
  const a = listActions().find((x) => x.id === id);
  if (!a) throw new HttpError(404, "Commande inconnue");
  if (a.kind === "ring") {
    if (pcRinging()) void stopPc();
    else void ringPc(who);
    return;
  }
  notify({ to: "pc", kind: "remote", title: `${who} : ${a.label}`, body: a.kind === "command" || a.kind === "open" ? (a.value ?? "") : "" });
  // Let the notification go out before the PC locks or goes to sleep.
  setTimeout(() => {
    if (!IS_WIN) return runUnix(a);
    switch (a.kind) {
      case "lock":
        return run("rundll32.exe", ["user32.dll,LockWorkStation"]);
      case "sleep":
        // Sleep (not hibernate): the PowerShell way works whatever the hibernation setting.
        return run("powershell.exe", ["-NoProfile", "-Command", "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false)"]);
      case "restart":
        return run("shutdown.exe", ["/r", "/t", "5", "/c", `Redémarrage demandé par ${who} (Dualo)`]);
      case "shutdown":
        return run("shutdown.exe", ["/s", "/t", "5", "/c", `Arrêt demandé par ${who} (Dualo)`]);
      case "logoff":
        return run("shutdown.exe", ["/l"]);
      case "open":
        // A site, a file or an app: Windows opens it with what goes with it.
        return run("cmd.exe", ["/c", "start", '""', a.value ?? ""]);
      case "command":
        return run("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", a.value ?? ""]);
    }
  }, 800);
}
