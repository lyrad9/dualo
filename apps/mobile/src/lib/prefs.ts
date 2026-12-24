import * as SecureStore from "expo-secure-store";

/** Small app settings, read synchronously by the bridge once loaded. */
const KEY = "dualo.prefs";
type Prefs = {
  saveToGallery: boolean;
  /** Automatic backup of new photos/videos to the PC, from `backupSince` (ms). */
  backup: boolean;
  backupSince: number;
  backupVideos: boolean;
  /** Send the iPhone clipboard to the PC when the app comes back on screen. */
  autoClip: boolean;
  /** The PC's Internet address (Cloudflare tunnel), used when the home Wi-Fi can't reach it. */
  remoteUrl: string;
  /** The addresses the PC last had on its networks. */
  hosts: string[];
};
let prefs: Prefs = { saveToGallery: true, backup: false, backupSince: 0, backupVideos: true, autoClip: true, remoteUrl: "", hosts: [] };
const listeners = new Set<() => void>();

export const loadPrefs = SecureStore.getItemAsync(KEY)
  .then((raw) => {
    if (raw) prefs = { ...prefs, ...JSON.parse(raw) };
    listeners.forEach((fn) => fn());
  })
  .catch(() => {});

export function getPrefs(): Prefs {
  return prefs;
}

export async function setPrefs(patch: Partial<Prefs>): Promise<void> {
  prefs = { ...prefs, ...patch };
  listeners.forEach((fn) => fn());
  await SecureStore.setItemAsync(KEY, JSON.stringify(prefs));
}

export function onPrefs(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
