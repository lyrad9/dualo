import { useCameraPermissions } from "expo-camera";
import { useKeepAwake } from "expo-keep-awake";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { bridge } from "../lib/bridge";
import { brand } from "../lib/theme";
import { Button } from "../lib/ui";

/**
 * The phone as the PC's webcam. The page (cam.html) comes from the PC over the Wi-Fi and is shown
 * as an https page, without which the system refuses the camera. Its two messages to the PC go
 * through the app; the video then goes straight to the PC, or through the app when it cannot. Nothing
 * passes through the Internet, unless the phone is outside home (relayUrl).
 */
export default function Webcam() {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const web = useRef<WebView<object>>(null);
  const [permission, ask] = useCameraPermissions();
  const [html, setHtml] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const r = await fetch(bridge.urlFor("/cam.html"));
      const text = await r.text();
      if (!r.ok || !text.includes("dualoReply")) throw new Error("Mets à jour Dualo sur le PC.");
      setHtml(text);
    } catch (e) {
      setError((e as Error).message.includes("Dualo") ? (e as Error).message : "Le PC ne répond pas. Dualo est-il ouvert sur le PC ?");
    }
  }, []);
  // The PC may still be being looked for (or found again elsewhere): ask once its address is known.
  const shown = useRef(false);
  shown.current = !!html;
  useEffect(() => {
    let at = "";
    return bridge.subscribe((s, d) => {
      if (shown.current) return;
      if (d.found && d.origin !== at) {
        at = d.origin;
        void load();
      } else if (!d.found && s === "offline") setError(d.error ?? "Le PC ne répond pas.");
    });
  }, [load]);
  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void ask();
  }, [permission, ask]);

  /**
   * No direct way between the page and the PC (this phone's own hotspot, some Wi-Fi networks): an https
   * page may not open a plain connection, so the app carries its pictures.
   */
  const line = useRef<WebSocket | null>(null);
  useEffect(() => () => line.current?.close(), []);
  const carry = (m: { op?: string; text?: string; data?: string }) => {
    if (m.op === "open") {
      const old = line.current;
      line.current = null;
      old?.close();
      const url = bridge.cameraUrl();
      const tell = (what: string, value: unknown = null) => web.current?.injectJavaScript(`dualoLine(${JSON.stringify(what)}, ${JSON.stringify(value)}); true;`);
      if (!url) return tell("close", 1006);
      const s = new WebSocket(url);
      line.current = s;
      s.onopen = () => line.current === s && tell("open");
      s.onmessage = (e) => line.current === s && typeof e.data === "string" && tell("message", e.data);
      s.onclose = (e) => {
        if (line.current !== s) return;
        line.current = null;
        tell("close", e.code ?? 1006);
      };
      return;
    }
    const s = line.current;
    if (!s) return;
    if (m.op === "close") {
      line.current = null;
      s.close();
    } else if (s.readyState === WebSocket.OPEN) {
      if (m.text !== undefined) s.send(m.text);
      else if (m.data) s.send(Uint8Array.from(atob(m.data), (c) => c.charCodeAt(0)).buffer);
    }
  };

  const onMessage = async (e: WebViewMessageEvent) => {
    let m: { type?: string; k?: number; path?: string; body?: unknown; op?: string; text?: string; data?: string };
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (m.type === "line") return carry(m);
    if (m.type === "nocam") {
      const url = bridge.webcamUrl();
      Alert.alert(
        "Caméra indisponible dans l'app",
        url ? "Ouvre la webcam dans le navigateur du téléphone." : "Sur le PC : Réglages de Dualo › active « Accès hors domicile », puis réessaie ici.",
        url ? [{ text: "Annuler", style: "cancel" }, { text: "Ouvrir", onPress: () => void Linking.openURL(url) }] : [{ text: "OK" }],
      );
      return;
    }
    if (m.type !== "ask" || !m.path?.startsWith("/api/camera/")) return;
    let ok = false;
    let body: unknown = "Le PC ne répond pas.";
    try {
      const r = await fetch(bridge.urlFor(m.path), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(m.body) });
      const j = await r.json();
      ok = r.ok;
      body = r.ok ? j : (j.error ?? body);
    } catch {
      /* the page tries again */
    }
    web.current?.injectJavaScript(`dualoReply(${Number(m.k)}, ${ok}, ${JSON.stringify(body)}); true;`);
  };

  const refused = permission && !permission.granted && !permission.canAskAgain;
  return (
    <View style={styles.page}>
      <StatusBar style="light" />
      {error || refused ? (
        <View style={styles.center}>
          <Text style={styles.title}>{refused ? "Autorise la caméra" : "PC injoignable"}</Text>
          <Text style={styles.text}>{refused ? "Dualo n'a pas le droit d'utiliser la caméra. Autorise-la dans les réglages du téléphone." : error}</Text>
          <Button title={refused ? "Ouvrir les réglages" : "Réessayer"} onPress={() => void (refused ? Linking.openSettings() : (bridge.retryNow(), load()))} style={{ marginTop: 24, alignSelf: "stretch" }} />
        </View>
      ) : html && permission?.granted ? (
        <WebView
          ref={web}
          source={{ html, baseUrl: "https://webcam.dualo.lyrad.dev/" }}
          injectedJavaScriptBeforeContentLoaded={`window.DUALO_AWAY=${JSON.stringify(bridge.relayUrl() ?? "")};window.DUALO_LINE=true;true;`}
          originWhitelist={["*"]}
          onMessage={(e) => void onMessage(e)}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          mediaCapturePermissionGrantType="grant"
          contentInsetAdjustmentBehavior="never"
          bounces={false}
          scrollEnabled={false}
          style={styles.page}
        />
      ) : (
        <View style={styles.center}>
          <ActivityIndicator color={brand.aqua} />
        </View>
      )}
      <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} hitSlop={8} accessibilityRole="button" accessibilityLabel="Retour" style={[styles.back, { top: insets.top + 10 }]}>
        <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
          <Path d="m15 18-6-6 6-6" />
        </Svg>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: brand.ink },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28 },
  title: { color: "#fff", fontSize: 28, fontWeight: "800", letterSpacing: -0.6, textAlign: "center" },
  text: { color: "#c3cae0", fontSize: 17, lineHeight: 24, marginTop: 12, textAlign: "center" },
  back: { position: "absolute", left: 14, width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(11,16,32,0.72)" },
});
