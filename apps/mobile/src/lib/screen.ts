import { requireOptionalNativeModule } from "expo";
import { useEffect, useState } from "react";
import { PermissionsAndroid, Platform } from "react-native";

/**
 * "Montrer mon écran" (Android, modules/dualo-screen): the app films the screen and sends it to the
 * PC, by itself, even behind another app. Null on iPhone (AirPlay does it) and in Expo Go.
 */
export type ScreenState = "off" | "connecting" | "live";
type Native = {
  state(): ScreenState;
  start(url: string): Promise<boolean>;
  stop(): void;
  addListener(name: "onState", fn: (e: { state: ScreenState; reason: string }) => void): { remove(): void };
};
const native = Platform.OS === "android" ? requireOptionalNativeModule<Native>("DualoScreen") : null;

export const canShowScreen = native !== null;

/** Why it stopped by itself; "" when the user asked for it. */
const WHY: Record<string, string> = {
  pc: "Arrêté depuis le PC.",
  other: "Un autre téléphone montre maintenant son écran.",
  system: "Android a arrêté la recopie (écran verrouillé, ou arrêtée depuis la barre du haut).",
  refused: "Le PC ne reconnaît plus ce téléphone. Relie-le à nouveau.",
  unreachable: "Le PC ne répond pas. Vérifie que Dualo y est ouvert et à jour.",
  lost: "La connexion avec le PC est perdue.",
  error: "Ce téléphone n'a pas réussi à filmer son écran.",
};

export function useScreen() {
  const [state, setState] = useState<ScreenState>(() => native?.state() ?? "off");
  const [why, setWhy] = useState("");
  useEffect(() => {
    if (!native) return;
    const sub = native.addListener("onState", (e) => {
      setState(e.state);
      setWhy(WHY[e.reason] ?? "");
    });
    setState(native.state());
    return () => sub.remove();
  }, []);

  /** Android asks for the permission each time: false when it was refused. */
  const start = async (url: string): Promise<boolean> => {
    if (!native) return false;
    setWhy("");
    // For the "Arrêter" button in the notifications. Refused: the rest works all the same.
    if (Number(Platform.Version) >= 33) await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS).catch(() => {});
    return native.start(url);
  };
  return { state, why, start, stop: () => native?.stop() };
}
