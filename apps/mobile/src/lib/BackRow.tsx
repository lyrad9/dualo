import { router } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useTheme } from "./theme";

/** The way back to the PC, for a page that is not in the tab bar. */
export function BackRow() {
  const t = useTheme();
  return (
    <Pressable onPress={() => router.navigate("/")} hitSlop={6} style={s.row} accessibilityRole="button" accessibilityLabel="Retour">
      <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={t.text} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        <Path d="m15 18-6-6 6-6" />
      </Svg>
      <Text style={[s.text, { color: t.text }]}>Retour</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", height: 44, paddingHorizontal: 10, alignSelf: "flex-start" },
  text: { fontSize: 17, fontWeight: "600" },
});
