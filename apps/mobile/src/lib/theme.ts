import { useColorScheme } from "react-native";

export const brand = { blue: "#2E5BFF", aqua: "#14D9C4", ink: "#0B1020" };

const light = {
  bg: "#F6F7FB",
  card: "#FFFFFF",
  sunken: "#EEF0F6",
  line: "#E4E7EF",
  text: "#0B1020",
  muted: "#5D6478",
  faint: "#687089",
  bar: "#FFFFFF",
  barLine: "#E4E7EF",
  good: "#0A7F5B",
  warn: "#A65F00",
  bad: "#CF3439",
};
const dark: typeof light = {
  bg: "#0B1020",
  card: "#111729",
  sunken: "#0E1426",
  line: "#232B45",
  text: "#EEF1F8",
  muted: "#A3ABC2",
  faint: "#8B94B3",
  bar: "#1B2340",
  barLine: "#2C3760",
  good: "#34D399",
  warn: "#FBBF24",
  bad: "#F87171",
};

export function useTheme() {
  return useColorScheme() === "dark" ? dark : light;
}
export type Theme = typeof light;
