import { Directory, File, Paths } from "expo-file-system";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets, type EdgeInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { StatusBar } from "expo-status-bar";
import { bridge } from "../../lib/bridge";
import { setImmersive, useImmersive } from "../../lib/immersive";
import { useSession } from "../../lib/session";
import { Button, Mark, Scene } from "../../lib/ui";
import { isPilot, setWeb, setWebPage, useWebPage } from "../../lib/web";
import { brand, useTheme } from "../../lib/theme";

/** Tells the PC interface it runs inside the app, which draws the tab bar, and where the notch and the home bar are. */
const margins = (i: EdgeInsets) =>
  `(() => { const r = document.documentElement; if (r) { r.style.setProperty("--safe-t", "${i.top}px"); r.style.setProperty("--safe-b", "${i.bottom}px"); } })(); true;`;
const INJECT = "window.DUALO_APP = true; window.DUALO_TABS = true; true;";
const front = (on: boolean) => `window.dispatchEvent(new CustomEvent("dualo:front", { detail: ${on} })); true;`;

function downloadsFolder(): Directory {
  const dir = new Directory(Paths.document, "Dualo", "Téléchargés");
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

export default function MyPc() {
  const t = useTheme();
  const { ready, pairing } = useSession();
  const [failed, setFailed] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [key, setKey] = useState(0);
  // Home Wi-Fi or Internet address: the page reloads from the new one when it changes.
  const [origin, setOrigin] = useState("");
  const [offline, setOffline] = useState("");
  useEffect(
    () =>
      bridge.subscribe((s, d) => {
        setOffline(s === "offline" && !d.found ? (d.error ?? "Le PC ne répond pas.") : "");
        if (d.found) setOrigin(d.origin);
      }),
    [],
  );
  // Found at another address: whatever failed at the old one no longer counts.
  useEffect(() => {
    setFailed(null);
    setLoading(true);
    setKey((k) => k + 1);
  }, [origin]);
  const trouble = failed ?? (origin ? null : offline || null);
  const immersive = useImmersive();
  const insets = useSafeAreaInsets();
  const web = useRef<WebView<object>>(null);
  const page = useWebPage();
  const pilot = isPilot(page);
  const loaded = !loading;
  // The tab bar opens the pages of the PC's interface once it is loaded.
  useEffect(() => {
    if (!loaded || failed || !pairing) return;
    setWeb((js) => web.current?.injectJavaScript(js));
    return () => setWeb(null);
  }, [loaded, failed, pairing, key]);
  useEffect(() => {
    if (loaded) web.current?.injectJavaScript(margins(insets));
  }, [loaded, insets]);
  // On another tab: the PC stops sending its screen.
  useFocusEffect(
    useCallback(() => {
      web.current?.injectJavaScript(front(true));
      return () => web.current?.injectJavaScript(front(false));
    }, []),
  );

  const onDownload = useCallback(
    async (url: string) => {
      if (!pairing) return;
      try {
        // The WebView's cookie isn't shared with native downloads: pass the secret explicitly.
        const withToken = `${url}${url.includes("?") ? "&" : "?"}t=${encodeURIComponent(pairing.token)}`;
        const file = await File.downloadFileAsync(withToken, downloadsFolder(), { idempotent: true });
        Alert.alert("Téléchargé", `« ${file.name} » est dans l'app Fichiers › Dualo › Téléchargés.`);
      } catch (e) {
        Alert.alert("Téléchargement impossible", (e as Error).message);
      }
    },
    [pairing],
  );

  if (!ready) {
    return (
      <View style={[styles.center, { backgroundColor: t.bg }]}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!pairing) {
    return (
      <Scene>
      <SafeAreaView style={styles.center}>
        <Mark size={84} />
        <Text style={[styles.title, { color: t.text }]}>Relie ton téléphone à ton PC</Text>
        <Text style={[styles.body, { color: t.muted }]}>
          Sur ton PC, ouvre Dualo : un code s'affiche. Scanne-le, une seule fois suffit.
        </Text>
        <Button title="Scanner le QR code du PC" onPress={() => router.push("/pair")} style={styles.cta} />
      </SafeAreaView>
      </Scene>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: immersive.remote ? "#000" : pilot ? brand.ink : t.bg }}>
      <StatusBar hidden={immersive.fullscreen} style={pilot && !trouble ? "light" : "auto"} />
      {trouble ? (
        <Scene>
        <View style={styles.center}>
          <Text style={[styles.title, { color: t.text }]}>PC injoignable</Text>
          <Text style={[styles.body, { color: t.muted }]}>
            {trouble}
          </Text>
          <Button
            title="Réessayer"
            onPress={() => {
              setFailed(null);
              setLoading(true);
              setKey((k) => k + 1);
              bridge.retryNow();
            }}
            style={styles.cta}
          />
        </View>
        </Scene>
      ) : !origin ? (
        <View style={[styles.center, { backgroundColor: brand.ink }]}>
          <Mark size={64} />
          <ActivityIndicator color={brand.aqua} style={{ marginTop: 28 }} />
        </View>
      ) : (
        <>
          <WebView
            key={key}
            ref={web}
            source={{ uri: `${origin}/pair?token=${encodeURIComponent(pairing.token)}` }}
            injectedJavaScriptBeforeContentLoaded={INJECT + margins(insets)}
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            allowsBackForwardNavigationGestures={!pilot}
            bounces={!pilot}
            sharedCookiesEnabled
            pullToRefreshEnabled={!pilot}
            onLoadEnd={() => setLoading(false)}
            onError={(e) => setFailed(e.nativeEvent.description || "Erreur réseau")}
            onHttpError={(e) => {
              if (e.nativeEvent.statusCode === 401) setFailed("Ce PC ne reconnaît plus ton téléphone : rescanne le QR code.");
            }}
            onFileDownload={(e) => void onDownload(e.nativeEvent.downloadUrl)}
            // The PC interface tells us when the PC is being piloted (full screen, no tab bar).
            onMessage={(e) => {
              try {
                const m = JSON.parse(e.nativeEvent.data);
                if (m.type === "route") setWebPage(String(m.name));
                if (m.type === "open" && m.screen === "notifications") router.navigate("/notifications");
                if (m.type === "open" && m.screen === "webcam") {
                  router.push("/webcam");
                  web.current?.injectJavaScript("history.back(); true;"); // coming back shows the page before
                }
                if (m.type === "remote") setImmersive({ remote: !!m.active, fullscreen: !!m.active && !!m.immersive });
              } catch {
                /* not ours */
              }
            }}
            // Lets the remote-control page open the iPhone keyboard from its own button.
            keyboardDisplayRequiresUserAction={false}
            hideKeyboardAccessoryView
            style={{ backgroundColor: pilot ? brand.ink : t.bg }}
          />
          {loading && (
            <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: brand.ink }]} pointerEvents="none">
              <Mark size={64} />
              <ActivityIndicator color={brand.aqua} style={{ marginTop: 28 }} />
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28 },
  title: { fontSize: 32, lineHeight: 36, letterSpacing: -0.9, fontWeight: "800", marginTop: 26, textAlign: "center" },
  body: { fontSize: 17, lineHeight: 24, marginTop: 12, textAlign: "center" },
  cta: { marginTop: 28, alignSelf: "stretch" },
});
