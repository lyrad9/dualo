import * as Notifications from "expo-notifications";
import { useSyncExternalStore } from "react";

/**
 * Banners for Dualo notifications. They arrive over the live connection with the PC,
 * so they can only show while the app is open (iOS pauses it otherwise); real push,
 * with the app closed, needs the Apple Developer account (see docs/NOTES-COMPTE-APPLE.md).
 */

export type Note = {
  id: number;
  at: number;
  kind: string;
  title: string;
  body: string;
  app?: string;
  link?: string;
};

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

let asked = false;
async function allowed(): Promise<boolean> {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted || asked) return cur.granted;
  asked = true;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Unread count for the tab badge: notes that arrived while the tab wasn't looked at. */
let unread = 0;
const unreadListeners = new Set<() => void>();
export function setUnread(n: number): void {
  unread = n;
  unreadListeners.forEach((fn) => fn());
}
export function useUnread(): number {
  return useSyncExternalStore(
    (fn) => {
      unreadListeners.add(fn);
      return () => unreadListeners.delete(fn);
    },
    () => unread,
  );
}

const listeners = new Set<(n: Note) => void>();
export function onNote(fn: (n: Note) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export async function showNote(n: Note): Promise<void> {
  setUnread(unread + 1);
  listeners.forEach((fn) => fn(n));
  try {
    if (!(await allowed())) return;
    await Notifications.scheduleNotificationAsync({
      content: { title: n.app ? `${n.app} · ${n.title}` : n.title, body: n.body || undefined, data: { link: n.link ?? null } },
      trigger: null, // now
    });
  } catch {
    /* notifications unavailable: the Notifications tab still has it */
  }
}
