import { File } from "expo-file-system";
import { useKeepAwake } from "expo-keep-awake";
import * as Media from "expo-media-library/legacy";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { appFolder, bridge, daysLeft, inboxFolder, INBOX_DAYS, keepFile, type BridgeState } from "../../lib/bridge";
import { useBackupStatus } from "../../lib/backup";
import * as Clipboard from "expo-clipboard";
import { shareFile, useLastClip } from "../../lib/clip";
import { useSession } from "../../lib/session";
import { brand, useTheme } from "../../lib/theme";
import { getPrefs, onPrefs, setPrefs } from "../../lib/prefs";
import { useTabBarSpace } from "../../lib/TabBar";
import { openWebPage } from "../../lib/web";
import { Badge, Button, Card, CardTitle, Scene, SectionTitle, Separator, SwitchRow } from "../../lib/ui";

function KeepAwake() {
  useKeepAwake("dualo-share");
  return null;
}

const LABEL: Record<BridgeState, string> = {
  idle: "En pause",
  connecting: "Connexion au PC…",
  connected: "Ton PC voit ce que tu partages",
  offline: "PC injoignable",
};

export default function Share() {
  const t = useTheme();
  const { pairing, forget } = useSession();
  const space = useTabBarSpace();
  const [state, setState] = useState<BridgeState>("idle");
  const [error, setError] = useState<string | undefined>();
  const [served, setServed] = useState(0);
  const [away, setAway] = useState(false);
  const [focused, setFocused] = useState(false);
  const [perm, setPerm] = useState<Media.PermissionResponse | null>(null);
  const [received, setReceived] = useState<{ name: string; uri: string; size: number; at: number; left: number }[]>([]);
  const [importing, setImporting] = useState(false);
  const [saveToGallery, setSaveToGallery] = useState(getPrefs().saveToGallery);
  const lastClip = useLastClip();
  const [clipBusy, setClipBusy] = useState(false);
  const sendClip = async () => {
    setClipBusy(true);
    try {
      const r = await bridge.syncClip(true);
      if (r === "empty") Alert.alert("Rien à envoyer", state === "connected" ? "Copie d'abord du texte ou une image sur le téléphone." : "PC non connecté.");
    } finally {
      setClipBusy(false);
    }
  };
  const copyShortcut = async () => {
    const url = bridge.shortcutUrl();
    if (!url) return;
    await Clipboard.setStringAsync(url);
    Alert.alert(
      "Lien copié",
      "Dans l'app Raccourcis : nouveau raccourci › « Obtenir le presse-papiers », puis « Obtenir le contenu de l'URL » : colle le lien, Méthode POST, Corps de requête « Fichier » = Presse-papiers. Nomme-le « Envoyer au PC ».\n\nPuis Réglages › Accessibilité › Toucher › Toucher le dos › Toucher deux fois › « Envoyer au PC ».",
    );
  };

  const [prefs, setPrefsState] = useState(getPrefs());
  useEffect(
    () =>
      onPrefs(() => {
        setSaveToGallery(getPrefs().saveToGallery);
        setPrefsState(getPrefs());
      }),
    [],
  );
  const backup = useBackupStatus();
  const toggleBackup = (on: boolean) => {
    if (!on) return void setPrefs({ backup: false });
    const day = 24 * 3600 * 1000;
    Alert.alert("Sauvegarder quelles photos ?", "Elles sont copiées sur le PC dans Images › Dualo, rangées par mois.", [
      { text: "Les nouvelles seulement", onPress: () => void setPrefs({ backup: true, backupSince: Date.now() }) },
      { text: "Les 30 derniers jours", onPress: () => void setPrefs({ backup: true, backupSince: Date.now() - 30 * day }) },
      { text: "Toute la galerie", onPress: () => void setPrefs({ backup: true, backupSince: 0 }) },
      { text: "Annuler", style: "cancel" },
    ]);
  };

  useEffect(
    () =>
      bridge.subscribe((s, d) => {
        setState(s);
        setError(d.error);
        setServed(d.served);
        setAway(d.away);
      }),
    [],
  );

  const refresh = useCallback(() => {
    Media.getPermissionsAsync().then(setPerm).catch(() => {});
    try {
      setReceived(
        inboxFolder()
          .list()
          .filter((i): i is File => i instanceof File)
          .sort((a, b) => (b.modificationTime ?? 0) - (a.modificationTime ?? 0))
          .slice(0, 30)
          .map((f) => ({ name: f.name, uri: f.uri, size: f.size ?? 0, at: f.modificationTime ?? 0, left: daysLeft(f) })),
      );
    } catch {
      setReceived([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      refresh();
      const id = setInterval(refresh, 4000);
      return () => {
        setFocused(false);
        clearInterval(id);
      };
    }, [refresh]),
  );

  const importFiles = async () => {
    setImporting(true);
    try {
      const picked = await File.pickFileAsync({ multipleFiles: true });
      if (picked.canceled) return;
      const dir = appFolder();
      for (const f of picked.result) {
        let target = new File(dir, f.name);
        const dot = f.name.lastIndexOf(".");
        for (let i = 1; target.exists; i++) {
          target = new File(dir, dot > 0 ? `${f.name.slice(0, dot)} (${i})${f.name.slice(dot)}` : `${f.name} (${i})`);
        }
        await f.copy(target);
      }
      Alert.alert("Importé", `${picked.result.length} fichier(s) visibles depuis le PC dans « Fichiers de l'app ».`);
    } catch (e) {
      Alert.alert("Import impossible", (e as Error).message);
    } finally {
      setImporting(false);
    }
  };

  if (!pairing) {
    return (
      <Scene>
      <SafeAreaView style={styles.center}>
        <Text style={[styles.h1, { color: t.text, textAlign: "center" }]}>Aucun PC relié</Text>
        <Text style={[styles.p, { color: t.muted, textAlign: "center" }]}>Scanne le QR code affiché par Dualo sur ton PC.</Text>
        <Button title="Scanner le QR code" onPress={() => router.push("/pair")} style={{ marginTop: 24, alignSelf: "stretch" }} />
      </SafeAreaView>
      </Scene>
    );
  }

  const tone = state === "connected" ? "good" : state === "offline" ? "bad" : "warn";
  const photosOk = perm?.granted;
  const limited = perm?.accessPrivileges === "limited";

  return (
    <Scene>
    <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
      {focused && state === "connected" && <KeepAwake />}
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: space }]} contentInsetAdjustmentBehavior="automatic">
        <Text style={[styles.h1, { color: t.text }]}>Partager</Text>
        <Text style={[styles.p, { color: t.muted }]}>Tant que Dualo est ouvert, ton PC peut parcourir tes photos, tes vidéos et les fichiers de l'app.</Text>

        <Card style={{ marginTop: 20, backgroundColor: brand.ink }}>
          <Text style={[styles.strong, { color: "#fff", fontSize: 20, letterSpacing: -0.4 }]}>Envoyer au PC</Text>
          <Text style={[styles.small, { color: "#B9C2DE", fontSize: 15, lineHeight: 21 }]}>Des photos, des vidéos ou des fichiers, dans le dossier que tu veux.</Text>
          <Button
            title="Choisir"
            onPress={() => {
              openWebPage("#/share");
              router.navigate("/");
            }}
            style={{ marginTop: 16 }}
          />
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Badge tone={tone}>{state === "connected" ? "Connecté" : state === "offline" ? "Hors ligne" : state === "connecting" ? "Connexion…" : "En pause"}</Badge>
          <View style={{ marginTop: 12 }}>
            <CardTitle
              description={state === "offline" && error ? error : `PC : ${away ? "par Internet (hors domicile)" : bridge.origin().replace(/^\w+:\/\/|:\d+$/g, "")}${served ? ` · ${served} envoi${served > 1 ? "s" : ""}` : ""}`}
            >
              {LABEL[state]}
            </CardTitle>
          </View>
          {state === "offline" && <Button title="Réessayer" kind="outline" size="md" onPress={() => bridge.retryNow()} style={{ marginTop: 14 }} />}
          {state === "connected" && (
            <Text style={[styles.small, { color: t.faint, marginTop: 12 }]}>L'écran reste allumé tant que tu es sur cet onglet.</Text>
          )}
        </Card>

        <SectionTitle>Photos et vidéos</SectionTitle>
        <Card>
          {photosOk ? (
            <>
              <Text style={[styles.strong, { color: t.text }]}>{limited ? "Accès limité aux photos choisies" : "Toute la galerie est visible depuis le PC"}</Text>
              <Text style={[styles.small, { color: t.muted }]}>
                {limited ? "Le PC ne voit que les photos que tu as sélectionnées. Change-le dans Réglages › Confidentialité › Photos." : "Rien n'est copié : le PC lit chaque photo seulement quand tu l'ouvres."}
              </Text>
            </>
          ) : (
            <>
              <Text style={[styles.strong, { color: t.text }]}>Autorise l'accès aux photos</Text>
              <Text style={[styles.small, { color: t.muted }]}>Pour que ton PC puisse afficher ta galerie.</Text>
              <Button
                title="Autoriser"
                size="md"
                onPress={async () => setPerm(await Media.requestPermissionsAsync())}
                style={{ marginTop: 14 }}
              />
            </>
          )}
          <Separator />
          <SwitchRow
            title="Ranger dans Photos ce que le PC envoie"
            description="Les photos et vidéos reçues vont dans l'album « Dualo ». Les autres fichiers restent dans Fichiers › Dualo."
            value={saveToGallery}
            onValueChange={(v) => void setPrefs({ saveToGallery: v })}
          />
        </Card>

        <SectionTitle>Sauvegarde sur le PC</SectionTitle>
        <Card>
          <SwitchRow
            title="Sauvegarder mes photos sur le PC"
            description="Quand l'app est ouverte, les nouvelles photos et vidéos sont copiées sur le PC. Rien n'est supprimé du téléphone."
            value={prefs.backup}
            onValueChange={toggleBackup}
          />
          {prefs.backup && (
            <>
              <Separator />
              <SwitchRow
                title="Inclure les vidéos"
                description="Les vidéos sont lourdes : décoche pour ne sauvegarder que les photos."
                value={prefs.backupVideos}
                onValueChange={(v) => void setPrefs({ backupVideos: v })}
              />
              <Text style={[styles.small, { color: t.muted, marginTop: 12 }]}>
                {state !== "connected"
                  ? "En attente du PC…"
                  : backup?.running
                    ? backup.pending > 0
                      ? `Copie en cours : ${backup.pending} restante${backup.pending > 1 ? "s" : ""}${backup.current ? ` (${backup.current})` : ""}`
                      : "Recherche des nouvelles photos…"
                    : backup && backup.count > 0
                      ? `À jour · ${backup.count} sauvegardée${backup.count > 1 ? "s" : ""} au total`
                      : "À jour"}
              </Text>
              {backup?.folder ? <Text style={[styles.small, { color: t.faint, marginTop: 4 }]} numberOfLines={2}>{backup.folder}</Text> : null}
            </>
          )}
        </Card>

        <SectionTitle>Webcam pour le PC</SectionTitle>
        <Card>
          <Text style={[styles.small, { color: t.muted }]}>
            La caméra du téléphone filme pour le PC : visio (Meet, Teams, Zoom) ou simple aperçu. La vidéo passe directement par ton Wi-Fi.
          </Text>
          <Button
            title="Utiliser comme webcam"
            size="md"
            onPress={() => router.push("/webcam")}
            style={{ marginTop: 14 }}
          />
        </Card>

        {/* An iPhone does it with its own "Recopie de l'écran" (AirPlay). */}
        {Platform.OS === "android" && (
          <>
            <SectionTitle>Écran sur le PC</SectionTitle>
            <Card>
              <Text style={[styles.small, { color: t.muted }]}>Affiche l'écran de ce téléphone en direct sur ton PC, sans câble.</Text>
              <Button title="Montrer mon écran" size="md" onPress={() => router.push("/screen")} style={{ marginTop: 14 }} />
            </Card>
          </>
        )}

        <SectionTitle>Presse-papiers</SectionTitle>
        <Card>
          <Text style={[styles.small, { color: t.muted }]}>
            Ctrl+C sur le PC (texte, capture, fichiers) arrive tout seul sur le téléphone quand l'app est ouverte. Ce que tu copies sur le téléphone part au PC dès que tu reviens dans l'app.
          </Text>
          <Separator />
          <SwitchRow
            title="Envoyer au retour dans l'app"
            description={Platform.OS === "ios" ? "Pour éviter la question « Autoriser à coller » : Réglages › Expo Go › Coller depuis d'autres apps › Autoriser." : undefined}
            value={prefs.autoClip}
            onValueChange={(v) => void setPrefs({ autoClip: v })}
          />
          <Button title="Envoyer mon presse-papiers maintenant" size="md" busy={clipBusy} onPress={sendClip} style={{ marginTop: 14 }} />
          {/* Back tap and the Shortcuts app only exist on iPhone. */}
          {Platform.OS === "ios" && (
            <>
              <Separator />
              <Text style={[styles.strong, { color: t.text }]}>Sans ouvrir Dualo : toucher le dos</Text>
              <Text style={[styles.small, { color: t.muted }]}>
                Deux tapes au dos de l'iPhone envoient ce que tu as copié (texte, photo, fichier) dans le presse-papiers du PC. À régler une fois avec l'app Raccourcis.
              </Text>
              <Button title="Copier le lien du raccourci" kind="outline" size="md" onPress={copyShortcut} style={{ marginTop: 14 }} />
              <Separator />
              <Text style={[styles.strong, { color: t.text }]}>Ouvrir un lien sur le PC</Text>
              <Text style={[styles.small, { color: t.muted }]}>
                Depuis Safari, WhatsApp… : bouton Partager › « Ouvrir sur le PC », et la page s'ouvre dans le navigateur du PC. À régler une fois avec l'app Raccourcis.
              </Text>
              <Button
                title="Copier le lien du raccourci « Ouvrir sur le PC »"
                kind="outline"
                size="md"
                onPress={async () => {
                  const url = bridge.openUrlShortcut();
                  if (!url) return;
                  await Clipboard.setStringAsync(url);
                  Alert.alert(
                    "Lien copié",
                    "Dans l'app Raccourcis : nouveau raccourci › (i) › active « Afficher dans la feuille de partage » et garde seulement « URL ». Ajoute l'action « Obtenir le contenu de l'URL » : colle le lien, Méthode POST, Corps de requête « Fichier » = Entrée du raccourci. Nomme-le « Ouvrir sur le PC ».",
                  );
                }}
                style={{ marginTop: 14 }}
              />
            </>
          )}
          {lastClip && (
            <View style={{ marginTop: 14 }}>
              <Text style={[styles.small, { color: t.faint, marginBottom: 4 }]}>
                {lastClip.dir === "in" ? `Reçu de ${lastClip.from}` : "Envoyé au PC"}{lastClip.kind === "image" ? " · image" : ""} · {new Date(lastClip.at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
              </Text>
              {lastClip.kind === "text" && <Text numberOfLines={3} style={[styles.small, { color: t.text }]}>{lastClip.text}</Text>}
              {lastClip.kind === "image" && lastClip.dir === "in" && (
                <Text style={[styles.small, { color: t.text }]}>Image prête : colle-la où tu veux (appui long › Coller).</Text>
              )}
              {lastClip.kind === "files" &&
                lastClip.files?.map((f) => (
                  <Pressable key={f.uri} onPress={() => void shareFile(f.uri)} style={[styles.row, { borderTopColor: t.line }]}>
                    <Text numberOfLines={1} style={[styles.rowName, { color: t.text }]}>{f.name}</Text>
                    <Text style={[styles.rowAction, { color: brand.blue }]}>Copier / ouvrir</Text>
                  </Pressable>
                ))}
              {lastClip.kind === "files" && (
                <Text style={[styles.small, { color: t.faint, marginTop: 6 }]}>
                  Touche un fichier, puis « Copier » pour le coller ailleurs, ou envoie-le directement (WhatsApp, Mail, Fichiers…).
                </Text>
              )}
            </View>
          )}
        </Card>

        <SectionTitle>Fichiers de l'app</SectionTitle>
        <Card>
          <Text style={[styles.small, { color: t.muted }]}>
            Les fichiers envoyés par le PC arrivent ici, pour {INBOX_DAYS} jours : ensuite ils s'effacent, sauf ceux que tu gardes. Touche un fichier pour l'ouvrir, le copier ou l'enregistrer dans Fichiers. Les photos et vidéos vont aussi dans Photos › Dualo si c'est activé.
          </Text>
          <Button title="Importer des fichiers" kind="outline" size="md" busy={importing} onPress={importFiles} style={{ marginTop: 14 }} />
          {received.length > 0 && (
            <View style={{ marginTop: 16 }}>
              <Text style={[styles.small, { color: t.faint, marginBottom: 6 }]}>Reçus du PC (temporaires)</Text>
              {received.map((f) => (
                <View key={f.uri} style={[styles.row, { borderTopColor: t.line }]}>
                  <Pressable onPress={() => void shareFile(f.uri)} style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={[styles.rowName, { color: t.text }]}>{f.name}</Text>
                    <Text style={[styles.rowMeta, { color: t.faint }]}>
                      {f.size > 1048576 ? `${(f.size / 1048576).toFixed(1)} Mo` : `${Math.max(1, Math.round(f.size / 1024))} Ko`} ·{" "}
                      {f.left <= 1 ? "effacé demain" : `effacé dans ${f.left} jours`}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      try {
                        keepFile(f.uri);
                        refresh();
                      } catch (e) {
                        Alert.alert("Impossible de garder ce fichier", (e as Error).message);
                      }
                    }}
                    hitSlop={8}
                  >
                    <Text style={[styles.rowAction, { color: brand.blue }]}>Garder</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </Card>

        <Button
          title="Changer de PC"
          kind="danger"
          onPress={() =>
            Alert.alert("Changer de PC ?", "Ton téléphone oublie ce PC. Tu devras rescanner un QR code.", [
              { text: "Annuler", style: "cancel" },
              {
                text: "Oublier ce PC",
                style: "destructive",
                onPress: async () => {
                  await forget();
                  router.push("/pair");
                },
              },
            ])
          }
          style={{ marginTop: 28 }}
        />
      </ScrollView>
    </SafeAreaView>
    </Scene>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28 },
  scroll: { paddingHorizontal: 18, paddingTop: 12 },
  h1: { fontSize: 34, fontWeight: "800", letterSpacing: -1 },
  p: { fontSize: 15, lineHeight: 21, marginTop: 6 },
  strong: { fontSize: 16, fontWeight: "600" },
  small: { fontSize: 14, lineHeight: 20, marginTop: 3 },
  file: { fontSize: 14, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 11, borderTopWidth: StyleSheet.hairlineWidth },
  rowName: { flex: 1, fontSize: 14.5 },
  rowMeta: { fontSize: 12.5 },
  rowAction: { fontSize: 13.5, fontWeight: "600" },
});

