import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { bridge } from "../lib/bridge";
import { canShowScreen, useScreen } from "../lib/screen";
import { useTheme } from "../lib/theme";
import { Badge, Button, Card, CardTitle, Scene } from "../lib/ui";

/** The phone's screen on the PC (Android). */
export default function Screen() {
  const t = useTheme();
  const { state, why, start, stop } = useScreen();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const [found, setFound] = useState(false);
  useEffect(() => bridge.subscribe((_s, d) => setFound(d.found)), []);

  const show = async () => {
    setError("");
    const url = found ? bridge.screenUrl() : null;
    if (!url) {
      bridge.retryNow();
      return setError("Le PC ne répond pas. Dualo est-il ouvert sur le PC ?");
    }
    setAsking(true);
    try {
      if (!(await start(url))) setError("Android n'a pas eu ton accord : rien n'est envoyé.");
    } catch {
      setError("Ce téléphone n'a pas réussi à filmer son écran.");
    } finally {
      setAsking(false);
    }
  };

  const problem = error || why;
  return (
    <Scene>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} hitSlop={8} accessibilityRole="button" accessibilityLabel="Retour" style={[styles.back, { backgroundColor: t.card }]}>
            <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={t.text} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
              <Path d="m15 18-6-6 6-6" />
            </Svg>
          </Pressable>
          <Text style={[styles.h1, { color: t.text }]} accessibilityRole="header">Montrer mon écran</Text>
          <Text style={[styles.p, { color: t.muted }]}>Ton écran s'affiche en direct sur ton PC, dans Dualo › Écran du téléphone. Sans câble ni réglage.</Text>

          <Card style={{ marginTop: 20 }}>
            {!canShowScreen ? (
              <CardTitle description="Installe l'app Dualo pour Android : Expo Go ne sait pas filmer l'écran.">Indisponible ici</CardTitle>
            ) : (
              <>
                <Badge tone={state === "live" ? "good" : state === "connecting" ? "warn" : problem ? "bad" : "neutral"}>
                  {state === "live" ? "En direct" : state === "connecting" ? "Connexion…" : "Arrêté"}
                </Badge>
                <View style={{ marginTop: 12 }}>
                  <CardTitle
                    description={
                      state === "live"
                        ? "Tu peux changer d'app : la recopie continue. Arrête-la ici ou depuis les notifications."
                        : state === "connecting"
                          ? "Recherche du PC…"
                          : problem || "Android te demandera ta permission à chaque fois."
                    }
                  >
                    {state === "live" ? "Ton PC voit ton écran" : state === "connecting" ? "Connexion au PC" : "Rien n'est envoyé"}
                  </CardTitle>
                </View>
                {state === "off" ? (
                  <Button title="Montrer mon écran" busy={asking} onPress={() => void show()} style={{ marginTop: 16 }} />
                ) : (
                  <Button title="Arrêter" kind="outline" onPress={stop} style={{ marginTop: 16 }} />
                )}
              </>
            )}
          </Card>
          <Text style={[styles.note, { color: t.muted }]}>
            Tout ce qui s'affiche est visible sur le PC, notifications comprises. Certaines apps, comme celles des banques, restent noires. Le son n'est pas envoyé.
          </Text>
        </ScrollView>
      </SafeAreaView>
    </Scene>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 20 },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  h1: { fontSize: 32, fontWeight: "800", letterSpacing: -0.8 },
  p: { fontSize: 16, lineHeight: 23, marginTop: 8 },
  note: { fontSize: 14, lineHeight: 20, marginTop: 16, paddingHorizontal: 4 },
});
