import { useSyncExternalStore } from "react";

/** Set by the PC interface (WebView) while the PC is being piloted: hide the tab bar, and the status bar in landscape. */
type State = { remote: boolean; fullscreen: boolean };
let state: State = { remote: false, fullscreen: false };
const listeners = new Set<() => void>();

export function setImmersive(next: State): void {
  if (next.remote === state.remote && next.fullscreen === state.fullscreen) return;
  state = next;
  listeners.forEach((fn) => fn());
}

export function useImmersive(): State {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state,
  );
}
