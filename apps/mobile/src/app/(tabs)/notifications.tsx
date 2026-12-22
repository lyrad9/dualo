import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { bridge } from "../../lib/bridge";
import { onNote, setUnread, type Note } from "../../lib/notes";
import { useSession } from "../../lib/session";
import { useTheme } from "../../lib/theme";
import { BackRow } from "../../lib/BackRow";
import { useTabBarSpace } from "../../lib/TabBar";
import { Button, Scene } from "../../lib/ui";

function ago(ms: number): string {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  return new Date(ms).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

/** Notifications sent to this iPhone by the PC: files received, chosen Windows notifications… */
export default function NotificationsTab() {
  const t = useTheme();
  const { pairing } = useSession();
  const [notes, setNotes] = useState<Note[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const space = useTabBarSpace();

  const call = useCallback(
    async (path: string, method = "GET") => {
      if (!pairing) throw new Error("Aucun PC relié");
      const r = await fetch(`${bridge.origin() || `http://${pairing.host}`}${path}`, {
        method,
        headers: { "x-dualo-token": pairing.token, "content-type": "application/json" },
        body: method === "POST" ? "{}" : undefined,
      });
      if (!r.ok) throw new Error(r.status === 401 ? "Ce téléphone n'est plus relié au PC." : `Erreur ${r.status}`);
      return r.json();
    },
    [pairing],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const f = await call("/api/notifications");
      setNotes(f.notes);
      setError(null);
      // Looking at the list = everything read.
      if (f.unread > 0) await call("/api/notifications/read", "POST");
      setUnread(0);
    } catch (e) {
      const msg = (e as Error).message;
      setError(/Network request failed/i.test(msg) ? "PC injoignable : même Wi-Fi ? Dualo lancé sur le PC ?" : msg);
    } finally {
      setLoading(false);
    }
  }, [call]);

  useFocusEffect(
    useCallback(() => {
      void load();
      const id = setInterval(load, 5000);
      return () => clearInterval(id);
    }, [load]),
  );
  useEffect(() => onNote(() => void load()), [load]);

  if (!pairing) {
    return (
      <Scene>
      <SafeAreaView style={styles.center}>
        <Text style={[styles.h1, { color: t.text, textAlign: "center" }]}>Aucun PC relié</Text>
        <Button title="Scanner le QR code" onPress={() => router.push("/pair")} style={{ marginTop: 24, alignSelf: "stretch" }} />
      </SafeAreaView>
      </Scene>
    );
  }

  return (
    <Scene>
    <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
      <BackRow />
      <FlatList
        data={notes}
        keyExtractor={(n) => String(n.id)}
        contentContainerStyle={[styles.list, { paddingBottom: space }]}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        ListHeaderComponent={
          <View style={{ marginBottom: 14 }}>
            <Text style={[styles.h1, { color: t.text }]}>Notifications</Text>
            <Text style={[styles.p, { color: t.muted }]}>Les fichiers reçus du PC, et les notifications Windows choisies dans ses réglages.</Text>
            {error && <Text style={[styles.p, { color: t.bad }]}>{error}</Text>}
          </View>
        }
        ListEmptyComponent={!error ? <Text style={[styles.empty, { color: t.faint }]}>Rien pour l'instant.</Text> : undefined}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        renderItem={({ item: n }) => (
          <Pressable style={[styles.card, { backgroundColor: t.card }]}>
            <View style={styles.row}>
              {n.app ? (
                <Text style={[styles.app, { color: t.muted, backgroundColor: t.sunken }]}>{n.app}</Text>
              ) : null}
              <Text style={[styles.time, { color: t.faint }]}>{ago(n.at)}</Text>
            </View>
            <Text style={[styles.title, { color: t.text }]}>{n.title}</Text>
            {n.body ? <Text style={[styles.body, { color: t.muted }]} numberOfLines={4}>{n.body}</Text> : null}
          </Pressable>
        )}
      />
    </SafeAreaView>
    </Scene>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28 },
  list: { paddingHorizontal: 18, paddingTop: 4 },
  h1: { fontSize: 34, fontWeight: "800", letterSpacing: -1 },
  p: { fontSize: 15, lineHeight: 21, marginTop: 6 },
  empty: { textAlign: "center", marginTop: 40, fontSize: 15 },
  card: { borderRadius: 20, padding: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  app: { fontSize: 13, fontWeight: "600", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, overflow: "hidden" },
  time: { fontSize: 13, marginLeft: "auto" },
  title: { fontSize: 15.5, fontWeight: "600" },
  body: { fontSize: 14, lineHeight: 19, marginTop: 3 },
});
