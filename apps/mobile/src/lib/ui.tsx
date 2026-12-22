import type { ReactNode } from "react";
import { ActivityIndicator, ImageBackground, Pressable, StyleSheet, Switch, Text, useColorScheme, View, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { brand, useTheme } from "./theme";

/**
 * Small native kit with the same shapes, sizes and variants as the shadcn/ui components
 * used in the PC interface (Button, Card, Badge, Separator, Switch row), so the app and
 * the web pages look like one product.
 */

export function Mark({ size = 56 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 256 256">
      <Path fill={brand.aqua} d="M101 36 H57 C44.9 36 35 45.9 35 58 V198 C35 210.1 44.9 220 57 220 H101 L69 188 V68 Z" />
      <Path fill={brand.blue} d="M125 36 H129 A92 92 0 0 1 129 220 H125 L93 188 H129 A58 60 0 0 0 129 68 H93 Z" />
    </Svg>
  );
}

/** The ribbons of light behind every page, as on the PC. */
export function Scene({ children }: { children: ReactNode }) {
  const dark = useColorScheme() === "dark";
  return (
    <ImageBackground source={require("../../assets/rubans.webp")} resizeMode="cover" style={{ flex: 1, backgroundColor: dark ? brand.ink : "#E9EEFC" }}>
      <View style={{ flex: 1, backgroundColor: dark ? "#0F1740E6" : "transparent" }}>{children}</View>
    </ImageBackground>
  );
}

type Variant = "default" | "secondary" | "outline" | "ghost" | "destructive";
/** Old names kept: primary = default, soft = secondary, danger = destructive (ghost-style). */
type Kind = Variant | "primary" | "soft" | "danger";

export function Button({
  title, onPress, kind = "default", size = "lg", busy = false, icon, style,
}: {
  title: string;
  onPress: () => void;
  kind?: Kind;
  size?: "sm" | "md" | "lg";
  busy?: boolean;
  icon?: ReactNode;
  style?: ViewStyle;
}) {
  const t = useTheme();
  const v: Variant = kind === "primary" ? "default" : kind === "soft" ? "secondary" : kind === "danger" ? "destructive" : kind;
  const look = {
    default: { bg: brand.blue, fg: "#fff", border: "transparent" },
    secondary: { bg: t.sunken, fg: t.text, border: "transparent" },
    outline: { bg: t.card, fg: t.text, border: t.line },
    ghost: { bg: "transparent", fg: t.text, border: "transparent" },
    destructive: { bg: "transparent", fg: t.bad, border: "transparent" },
  }[v];
  const h = size === "sm" ? 36 : size === "md" ? 44 : 50;
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => [
        s.btn,
        { height: h, backgroundColor: look.bg, borderColor: look.border, opacity: pressed ? 0.7 : 1 },
        v === "default" && s.shadow,
        style,
      ]}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      {busy ? (
        <ActivityIndicator color={look.fg} />
      ) : (
        <>
          {icon}
          <Text style={[s.btnText, { color: look.fg, fontSize: size === "sm" ? 14 : 16 }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const t = useTheme();
  return <View style={[s.card, { backgroundColor: t.card }, style]}>{children}</View>;
}

export function CardTitle({ children, description }: { children: string; description?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Text style={[s.cardTitle, { color: t.text }]}>{children}</Text>
      {description ? <Text style={[s.cardDesc, { color: t.muted }]}>{description}</Text> : null}
    </View>
  );
}

export function SectionTitle({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={[s.section, { color: t.text }]} accessibilityRole="header">{children}</Text>;
}

export function Separator() {
  const t = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.line, marginVertical: 12 }} />;
}

/** Status badge: a dot and a short word (Connecté, Hors ligne…). */
export function Badge({ children, tone = "neutral" }: { children: string; tone?: "neutral" | "good" | "warn" | "bad" | "brand" }) {
  const t = useTheme();
  const c = { neutral: t.muted, good: t.good, warn: t.warn, bad: t.bad, brand: brand.blue }[tone];
  return (
    <View style={[s.badge, { borderColor: c + "55", backgroundColor: c + "18" }]}>
      <View style={[s.badgeDot, { backgroundColor: c }]} />
      <Text style={[s.badgeText, { color: c }]}>{children}</Text>
    </View>
  );
}

/** A labelled setting with an iOS switch, like shadcn's Switch + Label. */
export function SwitchRow({
  title, description, value, onValueChange,
}: { title: string; description?: string; value: boolean; onValueChange: (v: boolean) => void }) {
  const t = useTheme();
  return (
    <View style={s.switchRow}>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[s.rowTitle, { color: t.text }]}>{title}</Text>
        {description ? <Text style={[s.cardDesc, { color: t.muted }]}>{description}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onValueChange} trackColor={{ true: brand.blue }} accessibilityLabel={title} />
    </View>
  );
}

const s = StyleSheet.create({
  btn: { borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 18, flexDirection: "row", gap: 8 },
  shadow: { shadowColor: brand.blue, shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  btnText: { fontWeight: "600" },
  card: { borderRadius: 24, padding: 18, shadowColor: "#0B1020", shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 10 }, elevation: 3 },
  cardTitle: { fontSize: 16, fontWeight: "600" },
  cardDesc: { fontSize: 13.5, lineHeight: 19 },
  section: { fontSize: 20, fontWeight: "700", letterSpacing: -0.4, marginTop: 32, marginBottom: 10, marginLeft: 2 },
  badge: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
  badgeDot: { width: 7, height: 7, borderRadius: 4 },
  badgeText: { fontSize: 12.5, fontWeight: "600" },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  rowTitle: { fontSize: 15.5, fontWeight: "600" },
});
