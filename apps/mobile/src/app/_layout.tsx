import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AppState } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { bridge } from "../lib/bridge";
import { SessionProvider, useSession } from "../lib/session";

/** Keeps the link with the PC open while the app is on screen (iOS pauses it in the background). */
function BridgeKeeper() {
  const { pairing } = useSession();
  useEffect(() => {
    if (!pairing) {
      bridge.stop();
      return;
    }
    if (AppState.currentState === "active") bridge.start(pairing);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") bridge.start(pairing);
      else if (s === "background") bridge.stop();
    });
    return () => sub.remove();
  }, [pairing]);
  return null;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <BridgeKeeper />
        <StatusBar style="auto" />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="webcam" />
          <Stack.Screen name="screen" />
          <Stack.Screen name="pair" options={{ presentation: "modal" }} />
        </Stack>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
