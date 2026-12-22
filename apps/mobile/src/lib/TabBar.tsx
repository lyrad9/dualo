import { router } from "expo-router";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useEffect, useState } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { useImmersive } from "./immersive";
import { useSession } from "./session";
import { brand, useTheme } from "./theme";
import { openWebPage, useWebPage } from "./web";

type Tab = { id: string; label: string; icon: string[]; hash?: string; pages: string[] };

/** The same four tabs as the page in a browser. The first three are pages of the PC's interface. */
const TABS: Tab[] = [
  {
    id: "pilot", label: "Piloter", hash: "#/", pages: ["home", "remote"],
    icon: ["M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z"],
  },
  {
    id: "files", label: "Fichiers", hash: "#/files", pages: ["files", "pc", "phone", "phonefiles", "history"],
    icon: ["M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"],
  },
  {
    id: "actions", label: "Commandes", hash: "#/actions", pages: ["actions", "player", "clipboard", "camera"],
    icon: ["M10 5H3", "M12 19H3", "M14 3v4", "M16 17v4", "M21 12h-9", "M21 19h-5", "M21 5h-7", "M8 10v4", "M8 12H3"],
  },
  { id: "share", label: "Partager", pages: ["share"], icon: ["m21 16-4 4-4-4", "M17 20V4", "m3 8 4-4 4 4", "M7 4v16"] },
];

export const TAB_BAR = 72;
/** Room to keep free under the pages, tab bar included. */
export const useTabBarSpace = () => TAB_BAR + Math.max(10, useSafeAreaInsets().bottom) + 18;

export function TabBar({ state }: BottomTabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { remote } = useImmersive();
  const { pairing } = useSession();
  const page = useWebPage();
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const [show, hide] = Platform.OS === "ios" ? (["keyboardWillShow", "keyboardWillHide"] as const) : (["keyboardDidShow", "keyboardDidHide"] as const);
    const a = Keyboard.addListener(show, () => setTyping(true));
    const b = Keyboard.addListener(hide, () => setTyping(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);

  const screen = state.routes[state.index]?.name;
  const inWeb = screen === "index";
  if (!pairing || typing || (inWeb && remote)) return null;
  const active = inWeb ? TABS.find((x) => x.pages.includes(page))?.id : screen === "share" ? "share" : undefined;

  const press = (tab: Tab) => {
    if (!tab.hash) return router.navigate("/share");
    openWebPage(tab.hash);
    if (!inWeb) router.navigate("/");
  };

  return (
    <View style={[s.bar, { bottom: Math.max(10, insets.bottom), backgroundColor: t.bar, borderColor: t.barLine }]} accessibilityRole="tablist">
      {TABS.map((tab) => {
        const on = tab.id === active;
        const color = on ? "#fff" : t.text;
        return (
          <Pressable
            key={tab.id}
            onPress={() => press(tab)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={tab.label}
            style={({ pressed }) => [s.tab, on && { backgroundColor: brand.blue }, pressed && !on && { backgroundColor: t.sunken }]}
          >
            <Svg width={23} height={23} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
              {tab.icon.map((d) => (
                <Path key={d} d={d} />
              ))}
            </Svg>
            <Text style={[s.label, { color }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    position: "absolute", left: 10, right: 10, height: TAB_BAR, flexDirection: "row", gap: 4, padding: 8, borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth, shadowColor: "#0B1020", shadowOpacity: 0.28, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 12,
  },
  tab: { flex: 1, borderRadius: 18, alignItems: "center", justifyContent: "center", gap: 3 },
  label: { fontSize: 11.5, fontWeight: "600" },
});
