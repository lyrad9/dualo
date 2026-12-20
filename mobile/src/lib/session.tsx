import * as SecureStore from "expo-secure-store";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

/** Which PC this iPhone is paired with: "192.168.1.117:4747" + the secret from the QR code. */
export type Pairing = { host: string; token: string };

type Ctx = {
  ready: boolean;
  pairing: Pairing | null;
  save: (p: Pairing) => Promise<void>;
  forget: () => Promise<void>;
};

const KEY = "dualo.pairing";
const SessionCtx = createContext<Ctx>({ ready: false, pairing: null, save: async () => {}, forget: async () => {} });
export const useSession = () => useContext(SessionCtx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [pairing, setPairing] = useState<Pairing | null>(null);

  useEffect(() => {
    SecureStore.getItemAsync(KEY)
      .then((raw) => raw && setPairing(JSON.parse(raw)))
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const save = useCallback(async (p: Pairing) => {
    await SecureStore.setItemAsync(KEY, JSON.stringify(p));
    setPairing(p);
  }, []);
  const forget = useCallback(async () => {
    await SecureStore.deleteItemAsync(KEY);
    setPairing(null);
  }, []);

  const value = useMemo(() => ({ ready, pairing, save, forget }), [ready, pairing, save, forget]);
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}

/** What a QR code (or the Expo Go link) tells us: the PC's address, plus a pairing code. */
export type PairingTicket = { host: string; code: string };

/** Accepts the PC's QR code (http://ip:port/pair?code=…) or an Expo link (…/--/pair?host=…&code=…). */
export function parsePairing(text: string): PairingTicket | null {
  // Parsed by hand: React Native's URL implementation is incomplete.
  const m = /^(\w+):\/\/([^/?#]+)[^?#]*\?([^#]*)/.exec(text.trim());
  if (!m) return null;
  const params: Record<string, string> = {};
  for (const part of m[3].split("&")) {
    const [k, v = ""] = part.split("=");
    try {
      params[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, " "));
    } catch {
      return null;
    }
  }
  const code = (params.code ?? "").replace(/\D/g, "");
  const host = params.host || (m[1].startsWith("http") ? m[2] : "");
  if (code.length !== 6 || !/^[\w.-]+:\d+$/.test(host)) return null;
  return { host, code };
}
