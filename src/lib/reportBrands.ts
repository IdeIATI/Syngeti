export type ReportBrandId = "syngeti" | "dlamb";

export type RgbTuple = [number, number, number];

export interface ReportBrandManual {
  id: ReportBrandId;
  name: string;
  shortName: string;
  tagline: string;
  manualLabel: string;
  headerStyle: "dark-banner" | "editorial-light";
  filePrefix: string;
  footerText: string;
  logos: {
    positive: string;
    negative: string;
    compactPositive: string;
  };
  /** Dimensões mínimas recomendadas em mm (Manual da Marca) */
  minWidthMm: number;
  minHeightMm: number;
  clearanceMm: number;
  swatches: [string, string, string];
  colors: {
    headerBg: RgbTuple;
    headerTitle: RgbTuple;
    headerSubtitle: RgbTuple;
    headerMeta: RgbTuple;
    primary: RgbTuple;
    secondary: RgbTuple;
    accentStripe: RgbTuple;
    divider: RgbTuple;
    tableHeadBg: RgbTuple;
    tableHeadText: RgbTuple;
    tableAltRow: RgbTuple;
    textDark: RgbTuple;
    textMuted: RgbTuple;
    kpiCardBg: RgbTuple;
    kpiCardBorder: RgbTuple;
    kpiAccent: RgbTuple;
    footerText: RgbTuple;
    success: RgbTuple;
    warning: RgbTuple;
    danger: RgbTuple;
  };
}

export const REPORT_BRAND_MANUAL_STORAGE_KEY = "syngeti_report_brand_manual";

/**
 * Registro central de Manuais de Marca para relatórios, exportações e impressões.
 * Para adicionar um novo manual no futuro, basta registrar uma nova entrada neste array.
 */
export const REPORT_BRAND_MANUALS: ReportBrandManual[] = [
  {
    id: "syngeti",
    name: "SyngeTI",
    shortName: "SyngeTI",
    tagline: "Plataforma de Gestão de TI",
    manualLabel: "Manual Oficial do Sistema (SyngeTI)",
    headerStyle: "dark-banner",
    filePrefix: "syngeti",
    footerText: "SyngeTI • Plataforma de Gestão de TI — Relatório Oficial",
    logos: {
      positive: "/branding/syngeti-report-positive.png",
      negative: "/branding/syngeti-report-negative.png",
      compactPositive: "/branding/syngeti-report-positive.png",
    },
    minWidthMm: 36,
    minHeightMm: 10,
    clearanceMm: 3,
    swatches: ["#0A1C2E", "#05ABC4", "#37DFDC"],
    colors: {
      headerBg: [10, 28, 46], // #0A1C2E
      headerTitle: [244, 247, 251], // #F4F7FB
      headerSubtitle: [5, 171, 196], // #05ABC4
      headerMeta: [203, 213, 225],
      primary: [5, 171, 196], // #05ABC4
      secondary: [10, 28, 46], // #0A1C2E
      accentStripe: [5, 171, 196],
      divider: [226, 232, 240],
      tableHeadBg: [10, 28, 46],
      tableHeadText: [255, 255, 255],
      tableAltRow: [244, 248, 252],
      textDark: [15, 23, 42],
      textMuted: [85, 87, 92], // #55575C
      kpiCardBg: [248, 250, 252],
      kpiCardBorder: [226, 232, 240],
      kpiAccent: [5, 171, 196],
      footerText: [100, 116, 139],
      success: [16, 185, 129],
      warning: [217, 119, 6],
      danger: [225, 29, 72],
    },
  },
  {
    id: "dlamb",
    name: "D'Lamb Sport",
    shortName: "D'Lamb",
    tagline: "Evolução em uniformes personalizados",
    manualLabel: "Manual de Marca D'Lamb Sport (26/12/2022)",
    headerStyle: "editorial-light",
    filePrefix: "dlamb",
    footerText: "D'Lamb Sport • Evolução em uniformes personalizados — Documento Oficial",
    logos: {
      positive: "/branding/dlamb-sport-positive.png",
      negative: "/branding/dlamb-sport-negative.png",
      compactPositive: "/branding/dlamb-sport-compact-positive.png",
    },
    // Manual p.07: redução mínima recomendada com slogan = 26mm x 15mm
    minWidthMm: 28,
    minHeightMm: 16.5,
    clearanceMm: 3,
    // Manual p.03: Vermelho #821F1B (PANTONE 7622 C) e Cinza #7A7774 (PANTONE 424 C)
    swatches: ["#821F1B", "#7A7774", "#FFFFFF"],
    colors: {
      headerBg: [255, 255, 255],
      headerTitle: [130, 31, 27], // #821F1B (PANTONE 7622 C)
      headerSubtitle: [122, 119, 116], // #7A7774 (PANTONE 424 C)
      headerMeta: [122, 119, 116], // #7A7774
      primary: [130, 31, 27], // #821F1B
      secondary: [122, 119, 116], // #7A7774
      accentStripe: [130, 31, 27], // #821F1B
      divider: [214, 211, 208],
      tableHeadBg: [130, 31, 27], // #821F1B
      tableHeadText: [255, 255, 255],
      tableAltRow: [248, 246, 246],
      textDark: [35, 31, 32],
      textMuted: [122, 119, 116], // #7A7774
      kpiCardBg: [250, 249, 249],
      kpiCardBorder: [224, 220, 218],
      kpiAccent: [130, 31, 27], // #821F1B
      footerText: [122, 119, 116], // #7A7774
      success: [22, 128, 86],
      warning: [180, 100, 18],
      danger: [130, 31, 27],
    },
  },
];

export function resolveReportBrand(id?: string | null): ReportBrandManual {
  const normalized = (id || "").trim().toLowerCase();
  return (
    REPORT_BRAND_MANUALS.find((b) => b.id === normalized) ||
    REPORT_BRAND_MANUALS[0]
  );
}

export function getStoredReportBrandId(): ReportBrandId {
  if (typeof window === "undefined") return "syngeti";
  try {
    const raw = window.localStorage.getItem(REPORT_BRAND_MANUAL_STORAGE_KEY);
    return resolveReportBrand(raw).id;
  } catch {
    return "syngeti";
  }
}

export function setStoredReportBrandId(brandId: ReportBrandId): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(REPORT_BRAND_MANUAL_STORAGE_KEY, resolveReportBrand(brandId).id);
  } catch {}
}
