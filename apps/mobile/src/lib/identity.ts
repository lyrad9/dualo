import Constants from "expo-constants";
import * as Device from "expo-device";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/** How this phone presents itself to the PC: real model, system, and a stable id. */
export function describeDevice() {
  const ipad = Platform.OS === "ios" && Platform.isPad;
  const android = Platform.OS === "android";
  const model = Device.modelName || (android ? "Téléphone Android" : ipad ? "iPad" : "iPhone");
  // Since iOS 16 the device name is just "iPhone" unless Apple grants an entitlement: use the model then.
  const own = Constants.deviceName ?? "";
  const generic = !own || /^(iPhone|iPad)$/i.test(own.trim());
  return {
    name: generic ? model : own,
    model,
    os: `${Device.osName ?? (android ? "Android" : ipad ? "iPadOS" : "iOS")} ${Device.osVersion ?? ""}`.trim(),
    kind: android ? "android" : ipad ? "ipad" : "iphone",
  };
}

const KEY = "dualo.client";
let cached: string | null = null;
/** Random id kept in the keychain: pairing again replaces this phone's old entry on the PC. */
export async function clientId(): Promise<string> {
  if (cached) return cached;
  let id = await SecureStore.getItemAsync(KEY).catch(() => null);
  if (!id) {
    id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    await SecureStore.setItemAsync(KEY, id).catch(() => {});
  }
  cached = id;
  return id;
}
