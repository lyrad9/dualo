import { Directory, File, Paths } from "expo-file-system";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { StatusBar } from "expo-status-bar";
import { bridge } from "../../lib/bridge";
import { setImmersive, useImmersive } from "../../lib/immersive";
import { useSession } from "../../lib/session";
import { Button, Mark } from "../../lib/ui";
import { brand, useTheme } from "../../lib/theme";

/** Tells the PC interface it runs inside the app (hides the "install the app" hints). */
const INJECT = "window.DUALO_APP = true; true;";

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
  useEffect(
    () =>
      bridge.subscribe((_s, d) => {
        if (d.origin) setOrigin((o) => (o === d.origin ? o : d.origin));
      }),
    [],
  );
  const immersive = useImmersive();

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
      <SafeAreaView style={[styles.center, { backgroundColor: t.bg }]}>
        <Mark size={72} />
        <Text style={[styles.title, { color: t.text }]}>Relie ton iPhone à ton PC</Text>
        <Text style={[styles.body, { color: t.muted }]}>
          Sur ton PC, ouvre Dualo puis « Connecter un iPhone ». Scanne ensuite le QR code affiché.
        </Text>
        <Button title="Scanner le QR code du PC" onPress={() => router.push("/pair")} style={styles.cta} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={immersive.fullscreen ? [] : ["top"]} style={{ flex: 1, backgroundColor: immersive.remote ? "#000" : t.card }}>
      <StatusBar hidden={immersive.fullscreen} style={immersive.remote ? "light" : "auto"} />
      {failed ? (
        <View style={[styles.center, { backgroundColor: t.bg }]}>
          <Text style={[styles.title, { color: t.text }]}>PC injoignable</Text>
          <Text style={[styles.body, { color: t.muted }]}>
            {failed}
            {"\n\n"}Vérifie que ton iPhone et ton PC sont sur le même Wi-Fi et que Dualo tourne sur le PC.
          </Text>
          <Button
            title="Réessayer"
            onPress={() => {
              setFailed(null);
              setLoading(true);
              setKey((k) => k + 1);
            }}
            style={styles.cta}
          />
        </View>
      ) : (
        <>
          <WebView
            key={key}
            source={{ uri: `${origin || `http://${pairing.host}`}/pair?token=${encodeURIComponent(pairing.token)}` }}
            injectedJavaScriptBeforeContentLoaded={INJECT}
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            allowsBackForwardNavigationGestures
            sharedCookiesEnabled
            pullToRefreshEnabled
            onLoadEnd={() => setLoading(false)}
            onError={(e) => setFailed(e.nativeEvent.description || "Erreur réseau")}
            onHttpError={(e) => {
              if (e.nativeEvent.statusCode === 401) setFailed("Ce PC ne reconnaît plus ton iPhone : rescanne le QR code.");
            }}
            onFileDownload={(e) => void onDownload(e.nativeEvent.downloadUrl)}
            // The PC interface tells us when the PC is being piloted (full screen, no tab bar).
            onMessage={(e) => {
              try {
                const m = JSON.parse(e.nativeEvent.data);
                if (m.type === "remote") setImmersive({ remote: !!m.active, fullscreen: !!m.active && !!m.immersive });
              } catch {
                /* not ours */
              }
            }}
            // Lets the remote-control page open the iPhone keyboard from its own button.
            keyboardDisplayRequiresUserAction={false}
            hideKeyboardAccessoryView
            style={{ backgroundColor: t.bg }}
          />
          {loading && (
            <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: t.bg }]} pointerEvents="none">
              <ActivityIndicator color={brand.blue} />
            </View>
          )}
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28 },
  title: { fontSize: 24, fontWeight: "700", marginTop: 22, textAlign: "center" },
  body: { fontSize: 16, lineHeight: 22, marginTop: 10, textAlign: "center" },
  cta: { marginTop: 28, alignSelf: "stretch" },
});
