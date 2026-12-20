import { useSyncExternalStore } from "react";

/** Progress of the automatic photo backup, as reported by the PC. */
export type BackupStatus = { enabled: boolean; running: boolean; pending: number; current: string; count: number; last: number; folder: string };
let status: BackupStatus | null = null;
const listeners = new Set<() => void>();

export function setBackupStatus(s: BackupStatus): void {
  status = s;
  listeners.forEach((fn) => fn());
}

export function useBackupStatus(): BackupStatus | null {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => status,
  );
}
