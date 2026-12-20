import * as Clipboard from "expo-clipboard";
import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { showNote } from "./notes";
import { useSyncExternalStore } from "react";
import { getPrefs } from "./prefs";

/**
 * Shared clipboard.
 * - PC → iPhone: the PC pushes text or an image as soon as it is copied there; it goes into the
 *   iPhone clipboard while the app is open (iOS gives apps no background access).
 * - iPhone → PC: when the app comes back on screen, what was copied meanwhile is sent to the PC
 *   (iOS may ask "Allow paste" unless Settings › Expo Go › Paste from other apps is "Allow").
 *   Without opening the app: the "Back Tap" shortcut posts the clipboard to the PC directly.
 */

export type ClipFile = { name: string; uri: string; size: number };
export type ClipInfo = { kind: "text" | "image" | "files"; text: string; from: string; at: number; dir: "in" | "out"; files?: ClipFile[] };
let last: ClipInfo | null = null;
const listeners = new Set<() => void>();
const set = (c: ClipInfo) => {
  last = c;
  listeners.forEach((fn) => fn());
};

// What the clipboard held the last time we touched it: no echo back to the PC.
let knownText = "";
let knownImage = "";
const fingerprint = (data: string) => `${data.length}:${data.slice(-200)}`;

/** The PC copied some text. */
export async function receiveClipText(text: string, from: string): Promise<void> {
  if (!text) return;
  try {
    await Clipboard.setStringAsync(text);
    knownText = text;
    set({ kind: "text", text, from, at: Date.now(), dir: "in" });
  } catch {
    /* clipboard unavailable */
  }
}

/** The PC copied an image (screenshot…): download it and put it in the clipboard. */
export async function receiveClipImage(url: string, from: string): Promise<void> {
  try {
    const target = new File(Paths.cache, `clip-${Date.now()}.png`);
    const f = await File.downloadFileAsync(url, target);
    const b64 = await f.base64();
    await Clipboard.setImageAsync(b64);
    f.delete();
    // Read our own image back (no prompt: it is ours) to recognise it later.
    const back = await Clipboard.getImageAsync({ format: "png" });
    knownImage = back ? fingerprint(back.data) : "";
    knownText = "";
    set({ kind: "image", text: "", from, at: Date.now(), dir: "in" });
  } catch {
    /* ignore */
  }
}

/**
 * Files copied on the PC (Ctrl+C in Explorer). iOS lets an Expo Go app put only text and images
 * in the clipboard, so documents wait in the app (a temporary folder, replaced at the next copy,
 * never in Photos or Files) and the share sheet copies, opens or sends them.
 */
export async function receiveClipFiles(files: { url: string; name: string; size: number }[], from: string): Promise<void> {
  const dir = new Directory(Paths.cache, "presse-papiers");
  try {
    if (dir.exists) dir.delete();
    dir.create({ intermediates: true });
    const out: ClipFile[] = [];
    for (const f of files) {
      const target = new File(dir, f.name.replace(/[\\/:*?"<>|]/g, "_"));
      const got = await File.downloadFileAsync(f.url, target);
      out.push({ name: f.name, uri: got.uri, size: f.size });
    }
    knownText = "";
    set({ kind: "files", text: "", from, at: Date.now(), dir: "in", files: out });
    void showNote({
      id: Date.now(),
      at: Date.now(),
      kind: "file",
      title: out.length > 1 ? `${out.length} fichiers copiés sur ${from}` : `« ${out[0]?.name} » copié sur ${from}`,
      body: "Dans Dualo › Partager › Presse-papiers : touche-le pour le coller, l'ouvrir ou l'envoyer.",
    });
  } catch {
    /* PC gone or no space: nothing to offer */
  }
}

/** iOS share sheet for a file: Copy (to paste it elsewhere), Save to Files, WhatsApp, Mail… */
export async function shareFile(uri: string): Promise<void> {
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri);
}

type Sender = { text: (t: string) => boolean; image: (base64: string) => Promise<boolean> };

/**
 * App back on screen: send what was copied on the iPhone since, if it is new.
 * `force` (button): send even if it was already sent.
 */
export async function sendPhoneClip(send: Sender, force = false): Promise<"text" | "image" | "same" | "empty" | "off"> {
  if (!force && !getPrefs().autoClip) return "off";
  if (await Clipboard.hasImageAsync()) {
    const img = await Clipboard.getImageAsync({ format: "png" });
    if (!img?.data) return "empty";
    const fp = fingerprint(img.data);
    if (!force && fp === knownImage) return "same";
    const base64 = img.data.replace(/^data:image\/\w+;base64,/, "");
    if (!(await send.image(base64))) return "empty";
    knownImage = fp;
    set({ kind: "image", text: "", from: "PC", at: Date.now(), dir: "out" });
    return "image";
  }
  if (await Clipboard.hasStringAsync()) {
    const text = (await Clipboard.getStringAsync()) ?? "";
    if (!text.trim()) return "empty";
    if (!force && text === knownText) return "same";
    if (!send.text(text)) return "empty";
    knownText = text;
    set({ kind: "text", text, from: "PC", at: Date.now(), dir: "out" });
    return "text";
  }
  return "empty";
}

export function useLastClip(): ClipInfo | null {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => last,
  );
}
