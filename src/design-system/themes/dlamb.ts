import type { ThemeDefinition } from "./types";
import { BRAND_COLORS } from "../tokens/colors";

export const dlambTheme: ThemeDefinition = {
  id: "dlamb",
  label: "D’Lamb",
  description: "Personalização institucional D’Lamb Sport (Cinza Escuro)",
  isDark: true,
  previewPrimary: BRAND_COLORS.dlambRed,
  colors: {
    bgApp: "#181716",
    bgSidebar: "#1F1E1D",
    bgHeader: "#1F1E1D",
    surface1: "#252322",
    surface2: "#2F2D2B",
    surface3: "#383533",
    border: "#4A4744",
    textPrimary: "#F5F3F1",
    textSecondary: "#C7C3BF",
    textMuted: "#9E9A96",
    primary: BRAND_COLORS.dlambRed,
    primaryStrong: "#6A1815",
    primaryHover: "#9B2722",
    primarySoft: "rgba(130, 31, 27, 0.26)",
    primaryForeground: "#FFFFFF",
    secondary: BRAND_COLORS.dlambGray,
    link: "#EA726C",
  },
};
