import type { Status } from "./api";

/**
 * The system of the computer Dualo runs on (not the phone's), known once /api/status has answered.
 * An agent from before macOS and Linux says nothing: it is a Windows PC that can do everything.
 */

export type Os = "windows" | "macos" | "linux";
export type Features = {
  remote: boolean;
  remoteReason: string;
  laser: boolean;
  webcam: boolean;
  airplay: boolean;
  secondScreen: boolean;
  osNotifications: boolean;
  dynamicLock: boolean;
};

let os: Os = "windows";
let features: Features = { remote: true, remoteReason: "", laser: true, webcam: true, airplay: true, secondScreen: true, osNotifications: true, dynamicLock: true };

export function setComputer(s: Status): void {
  if (s.os) os = s.os;
  if (s.features) features = s.features;
}

export const pcOs = () => os;
export const can = () => features;

const WORDS = {
  windows: { name: "Windows", trash: "la Corbeille de Windows", files: "l'Explorateur", paste: "Ctrl+V", copy: "Ctrl+C", shell: "Commande PowerShell", example: "Start-Process notepad", app: "C:\\…\\app.exe" },
  macos: { name: "macOS", trash: "la corbeille du Mac", files: "le Finder", paste: "⌘V", copy: "⌘C", shell: "Commande du Terminal", example: "open -a Notes", app: "Safari" },
  linux: { name: "Linux", trash: "la corbeille", files: "tes fichiers", paste: "Ctrl+V", copy: "Ctrl+C", shell: "Commande du terminal", example: "gnome-calculator", app: "/usr/bin/…" },
};
export const words = () => WORDS[os];
