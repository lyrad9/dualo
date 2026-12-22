import { useSyncExternalStore } from "react";

/** The PC's interface (a WebView, in the first tab) as seen from the rest of the app: its page, and how to change it. */
let page = "home";
let inject: ((js: string) => void) | null = null;
let wanted: string | null = null;
const listeners = new Set<() => void>();

const open = (hash: string) => `location.hash = ${JSON.stringify(hash)}; true;`;

export function setWebPage(name: string): void {
  if (name === page) return;
  page = name;
  listeners.forEach((fn) => fn());
}
export function useWebPage(): string {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => page,
  );
}

/** Set by the WebView's screen; a page asked for before that opens as soon as the WebView is there. */
export function setWeb(fn: ((js: string) => void) | null): void {
  inject = fn;
  if (fn && wanted) {
    fn(open(wanted));
    wanted = null;
  }
}
export function openWebPage(hash: string): void {
  if (inject) inject(open(hash));
  else wanted = hash;
}

/** Pages of the PC's interface where its screen is shown: always dark, and no page to pull or swipe. */
export const isPilot = (name: string) => name === "home" || name === "remote" || name === "screen";
