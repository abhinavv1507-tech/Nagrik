import { useColorScheme } from "react-native";

const light = { bg: "#F7F6F2", surface: "#FFFFFF", surface2: "#F0EEE9", text: "#1B1A17", muted: "#6B665E", border: "#E8E3DA", accent: "#8B6B3D", accentSoft: "#F1EADF", danger: "#B42318", success: "#18794E" };
const dark = { bg: "#171613", surface: "#22211D", surface2: "#2B2924", text: "#F4F1EB", muted: "#B7B0A4", border: "#3B3831", accent: "#D2B17B", accentSoft: "#393124", danger: "#FF8A80", success: "#72D6A3" };
export type Theme = typeof light;
export function useTheme(): Theme { return useColorScheme() === "dark" ? dark : light; }
