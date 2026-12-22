import { clientId, describeDevice } from "../lib/identity";
import { CameraView, useCameraPermissions } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { parsePairing, useSession } from "../lib/session";
import { brand } from "../lib/theme";
import { Button } from "../lib/ui";

type Phase = "scan" | "manual" | "waiting" | "refused";

/**
 * Pairing: the PC's address and 6-digit code come from the Expo Go link, the QR code, or
 * are typed by hand. The PC then shows "Nouvel appareil" and must click "Autoriser";
 * only then does this iPhone receive its own secret.
 */
export default function Pair() {
  const params = useLocalSearchParams<{ host?: string; code?: string }>();
  const { save } = useSession();
  const [permission, requestPermission] = useCameraPermissions();
  const [phase, setPhase] = useState<Phase>("scan");
  const [error, setError] = useState<string | null>(null);
  const [host, setHost] = useState(params.host ?? "");
  const [code, setCode] = useState("");
  const busy = useRef(false);

  const start = async (h: string, c: string) => {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    setPhase("waiting");
    const base = `http://${h.trim()}`;
    try {
      const res = await fetch(`${base}/api/pair/claim`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: c, ...describeDevice(), client: await clientId() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Erreur ${res.status}`);
      for (;;) {
        const w = await fetch(`${base}/api/pair/wait?id=${encodeURIComponent(data.request)}`).then((r) => r.json());
        if (w.status === "pending") continue;
        if (w.status === "approved" && w.token) {
          await save({ host: h.trim(), token: w.token });
          router.replace("/");
          return;
        }
        if (w.status === "refused") {
          setPhase("refused");
        } else {
          setPhase("manual");
          setError("La demande a expiré. Recommence avec le code affiché sur le PC.");
        }
        return;
      }
    } catch (e) {
      const msg = (e as Error).message;
      setPhase("manual");
      setError(/Network request failed/i.test(msg) ? "PC injoignable : vérifie l'adresse et que tu es sur le même Wi-Fi." : msg);
    } finally {
      busy.current = false;
    }
  };

  // Opened from the Expo Go link: everything is already there.
  useEffect(() => {
    if (params.host && params.code && /^\d{6}$/.test(params.code)) void start(params.host, params.code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.host, params.code]);

  if (phase === "waiting" || phase === "refused") {
    return (
      <SafeAreaView style={[styles.root, styles.center]}>
        {phase === "waiting" ? (
          <>
            <ActivityIndicator size="large" color={brand.aqua} />
            <Text style={styles.big}>Confirme sur ton PC</Text>
            <Text style={styles.hint}>Une fenêtre « Nouvel appareil » vient de s'ouvrir dans Dualo sur le PC. Clique sur « Autoriser ».</Text>
          </>
        ) : (
          <>
            <Text style={styles.big}>Demande refusée</Text>
            <Text style={styles.hint}>Le PC n'a pas autorisé ce téléphone.</Text>
            <Button title="Réessayer" onPress={() => setPhase("scan")} style={{ marginTop: 24, alignSelf: "stretch" }} />
          </>
        )}
      </SafeAreaView>
    );
  }

  if (phase === "manual") {
    return (
      <KeyboardAvoidingView behavior="padding" style={styles.root}>
        <SafeAreaView style={styles.overlay}>
          <View style={styles.header}>
            <Text style={styles.title}>Saisir le code</Text>
            <Pressable onPress={() => setPhase("scan")} hitSlop={12}>
              <Text style={styles.close}>Scanner</Text>
            </Pressable>
          </View>
          <Text style={[styles.hint, { marginTop: 12 }]}>Les deux sont affichés sur le PC, dans « Connecter un appareil ».</Text>
          <Text style={styles.label}>Adresse du PC</Text>
          <TextInput
            value={host}
            onChangeText={setHost}
            placeholder="192.168.1.20:4747"
            placeholderTextColor="#8B94B3"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="numbers-and-punctuation"
            style={styles.input}
          />
          <Text style={styles.label}>Code à 6 chiffres</Text>
          <TextInput
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
            placeholder="••••••"
            placeholderTextColor="#8B94B3"
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            style={[styles.input, styles.code]}
          />
          {error && <Text style={styles.error}>{error}</Text>}
          <Button
            title="Se connecter"
            onPress={() => {
              if (!/^[\w.-]+:\d+$/.test(host.trim())) return setError("Adresse attendue : 192.168.1.20:4747");
              if (code.length !== 6) return setError("Le code fait 6 chiffres.");
              void start(host, code);
            }}
            style={{ marginTop: 20, alignSelf: "stretch" }}
          />
        </SafeAreaView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <View style={styles.root}>
      {permission?.granted ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={({ data }) => {
            if (busy.current) return;
            const t = parsePairing(data);
            if (t) {
              setHost(t.host);
              void start(t.host, t.code);
            } else setError("Ce QR code n'est pas un code Dualo.");
          }}
        />
      ) : null}
      <SafeAreaView style={styles.overlay}>
        <View style={styles.header}>
          <Text style={styles.title}>Scanne le code de ton PC</Text>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Text style={styles.close}>Fermer</Text>
          </Pressable>
        </View>
        {permission?.granted ? (
          <>
            <View style={styles.frame} />
            <Text style={styles.hint}>{error ?? "Sur le PC : ouvre Dualo, puis « Connecter un appareil »."}</Text>
          </>
        ) : (
          <View style={styles.ask}>
            <Text style={styles.hint}>Dualo a besoin de l'appareil photo pour lire le QR code affiché sur ton PC.</Text>
            <Button title="Autoriser l'appareil photo" onPress={() => void requestPermission()} style={{ marginTop: 20 }} />
          </View>
        )}
        <Pressable onPress={() => setPhase("manual")} style={styles.manual} hitSlop={8}>
          <Text style={styles.close}>Saisir le code à la main</Text>
        </Pressable>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: brand.ink },
  center: { alignItems: "center", justifyContent: "center", paddingHorizontal: 28 },
  overlay: { flex: 1, alignItems: "center", paddingHorizontal: 24 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", alignSelf: "stretch", paddingVertical: 12 },
  title: { color: "#fff", fontSize: 22, fontWeight: "800", letterSpacing: -0.5 },
  big: { color: "#fff", fontSize: 32, letterSpacing: -0.9, fontWeight: "800", marginTop: 20, textAlign: "center" },
  close: { color: brand.aqua, fontSize: 16, fontWeight: "600" },
  frame: { width: 250, height: 250, marginTop: 90, borderRadius: 40, borderWidth: 5, borderColor: brand.aqua },
  hint: { color: "#fff", opacity: 0.9, fontSize: 16, lineHeight: 23, textAlign: "center", marginTop: 28 },
  ask: { flex: 1, justifyContent: "center", alignSelf: "stretch" },
  manual: { position: "absolute", bottom: 48 },
  label: { color: "#B9C2DE", fontSize: 15, fontWeight: "600", alignSelf: "stretch", marginTop: 22, marginBottom: 6 },
  input: { alignSelf: "stretch", height: 54, borderRadius: 18, backgroundColor: "#1B2340", color: "#fff", paddingHorizontal: 16, fontSize: 17 },
  code: { fontSize: 26, letterSpacing: 10, textAlign: "center", fontVariant: ["tabular-nums"] },
  error: { color: "#F87171", marginTop: 14, textAlign: "center" },
});
