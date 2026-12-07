import type { jsPDF } from "jspdf";
import { ReportBrandManual, RgbTuple, resolveReportBrand, ReportBrandId } from "@/lib/reportBrands";

export interface ReportBrandLogoAsset {
  dataUrl: string;
  width: number;
  height: number;
}

export interface BrandedKpiItem {
  label: string;
  value: string | number;
  color?: RgbTuple;
}

const logoCache = new Map<string, ReportBrandLogoAsset | null>();

/**
 * Carrega e memoriza o PNG oficial da marca para inserção vetorial/proporcional no jsPDF.
 */
export async function loadReportBrandLogo(
  logoUrl: string
): Promise<ReportBrandLogoAsset | null> {
  if (typeof window === "undefined") return null;
  if (logoCache.has(logoUrl)) {
    return logoCache.get(logoUrl) || null;
  }

  try {
    const img = new Image();
    img.crossOrigin = "anonymous";

    const loaded = await new Promise<ReportBrandLogoAsset | null>((resolve) => {
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth || 400;
          canvas.height = img.naturalHeight || 160;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0);
          resolve({
            dataUrl: canvas.toDataURL("image/png"),
            width: canvas.width,
            height: canvas.height,
          });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = logoUrl;
    });

    logoCache.set(logoUrl, loaded);
    return loaded;
  } catch {
    return null;
  }
}

/**
 * Desenha o cabeçalho institucional do PDF de acordo com o manual da marca selecionada,
 * respeitando redução mínima recomendada, área de arejamento e proporções originais.
 */
export function drawBrandedPdfHeader(
  doc: jsPDF,
  brand: ReportBrandManual,
  logo: ReportBrandLogoAsset | null,
  meta: {
    title: string;
    subtitle?: string;
    authorName?: string;
    totalLabel?: string;
    emissionDate?: string;
  }
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const emission =
    meta.emissionDate ||
    new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const margin = 14;

  if (brand.headerStyle === "editorial-light") {
    // Estilo editorial fiel ao Manual D'Lamb Sport (fundo limpo, faixa lateral #821F1B e divisória #7A7774)
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageWidth, 29, "F");

    // Faixa vertical esquerda #821F1B (PANTONE 7622 C)
    doc.setFillColor(...brand.colors.primary);
    doc.rect(0, 0, 4, 29, "F");

    // Linha horizontal de base em #821F1B + fio fino em #7A7774
    doc.setFillColor(...brand.colors.primary);
    doc.rect(0, 27.5, pageWidth, 1.3, "F");

    // Área do logotipo à esquerda respeitando redução mínima (>= 28mm largura) e arejamento
    let logoRightEdge = margin;
    if (logo && logo.width > 0 && logo.height > 0) {
      const targetH = Math.max(brand.minHeightMm, 18.5);
      let drawW = targetH * (logo.width / logo.height);
      let drawH = targetH;
      if (drawW < brand.minWidthMm) {
        drawW = brand.minWidthMm;
        drawH = drawW * (logo.height / logo.width);
      }
      const logoX = 8 + brand.clearanceMm;
      const logoY = Math.max(brand.clearanceMm, (27.5 - drawH) / 2);
      doc.addImage(logo.dataUrl, "PNG", logoX, logoY, drawW, drawH, undefined, "FAST");
      logoRightEdge = logoX + drawW + 4;
    } else {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(...brand.colors.primary);
      doc.text(brand.name.toUpperCase(), 10, 12);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...brand.colors.secondary);
      doc.text(brand.tagline, 10, 17);
      logoRightEdge = 62;
    }

    // Divisória vertical Cinza D'Lamb (#7A7774)
    doc.setDrawColor(...brand.colors.secondary);
    doc.setLineWidth(0.35);
    doc.line(logoRightEdge, 5, logoRightEdge, 23);

    // Título e subtítulo do relatório
    const textX = logoRightEdge + 5;
    const maxTitleW = Math.max(60, pageWidth - textX - 58);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...brand.colors.headerTitle);
    doc.text(meta.title, textX, 11.5, { maxWidth: maxTitleW });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...brand.colors.headerSubtitle);
    doc.text(meta.subtitle || brand.tagline, textX, 17.2, { maxWidth: maxTitleW });

    // Metadados à direita
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...brand.colors.headerMeta);
    doc.text(`Emissão: ${emission}`, pageWidth - margin, 9.5, { align: "right" });
    doc.text(`Responsável: ${meta.authorName || "Administrador"}`, pageWidth - margin, 14, { align: "right" });
    if (meta.totalLabel) {
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...brand.colors.primary);
      doc.text(meta.totalLabel, pageWidth - margin, 18.5, { align: "right" });
    }

    return 33;
  }

  // Padrão SyngeTI (Banner Dark #0A1C2E + destaque ciano #05ABC4)
  doc.setFillColor(...brand.colors.headerBg);
  doc.rect(0, 0, pageWidth, 25, "F");

  doc.setFillColor(...brand.colors.accentStripe);
  doc.rect(0, 25, pageWidth, 1.8, "F");

  if (logo && logo.width > 0 && logo.height > 0) {
    const drawH = 14.5;
    const drawW = drawH * (logo.width / logo.height);
    doc.addImage(logo.dataUrl, "PNG", margin, 5.2, drawW, drawH, undefined, "FAST");
  } else {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(...brand.colors.headerTitle);
    doc.text(brand.name, margin, 11.5);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...brand.colors.headerSubtitle);
    doc.text(brand.tagline, margin, 17);
  }

  // Título centralizado ou deslocado para evitar choque em retrato
  const titleX = pageWidth < 230 ? pageWidth / 2 + 10 : pageWidth / 2;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(pageWidth < 230 ? 9.5 : 11);
  doc.setTextColor(...brand.colors.headerTitle);
  doc.text(meta.title, titleX, 11, { align: "center", maxWidth: pageWidth < 230 ? 85 : 120 });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(...brand.colors.headerMeta);
  doc.text(meta.subtitle || brand.tagline, titleX, 16.5, {
    align: "center",
    maxWidth: pageWidth < 230 ? 85 : 120,
  });

  // Metadados à direita
  doc.setFontSize(7.5);
  doc.setTextColor(...brand.colors.headerTitle);
  doc.text(`Emissão: ${emission}`, pageWidth - margin, 9, { align: "right" });
  doc.text(`Operador: ${meta.authorName || "Administrador"}`, pageWidth - margin, 13.8, { align: "right" });
  if (meta.totalLabel) {
    doc.setTextColor(...brand.colors.headerSubtitle);
    doc.setFont("helvetica", "bold");
    doc.text(meta.totalLabel, pageWidth - margin, 18.6, { align: "right" });
  }

  return 31;
}

/**
 * Desenha os cartões de KPI estilizados segundo a paleta oficial da marca selecionada.
 */
export function drawBrandedKpiCards(
  doc: jsPDF,
  brand: ReportBrandManual,
  kpis: BrandedKpiItem[],
  startY: number
): number {
  if (!kpis.length) return startY;

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const gap = 3.5;
  const cardWidth = (pageWidth - margin * 2 - gap * (kpis.length - 1)) / kpis.length;
  const cardHeight = 15;

  kpis.forEach((kpi, idx) => {
    const x = margin + idx * (cardWidth + gap);
    const accentColor = kpi.color || brand.colors.primary;

    doc.setFillColor(...brand.colors.kpiCardBg);
    doc.setDrawColor(...brand.colors.kpiCardBorder);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, startY, cardWidth, cardHeight, 2, 2, "FD");

    // Tarja superior com a cor oficial do indicador
    doc.setFillColor(...accentColor);
    doc.roundedRect(x, startY, cardWidth, 1.8, 0.8, 0.8, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.4);
    doc.setTextColor(...brand.colors.textMuted);
    doc.text(kpi.label, x + cardWidth / 2, startY + 6.4, {
      align: "center",
      maxWidth: cardWidth - 3,
    });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...accentColor);
    doc.text(String(kpi.value), x + cardWidth / 2, startY + 12.6, { align: "center" });
  });

  return startY + cardHeight + 4;
}

/**
 * Aplica rodapé padronizado em todas as páginas após a renderização final da tabela.
 */
export function drawBrandedPdfFooters(doc: jsPDF, brand: ReportBrandManual): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const totalPages = doc.getNumberOfPages();
  const margin = 14;

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    doc.setDrawColor(...brand.colors.divider);
    doc.setLineWidth(0.3);
    doc.line(margin, pageHeight - 11.5, pageWidth - margin, pageHeight - 11.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...brand.colors.footerText);
    doc.text(brand.footerText, margin, pageHeight - 6.2);

    const pageStr = `Página ${p} de ${totalPages}`;
    if (brand.headerStyle === "editorial-light") {
      // Detalhe gráfico no canto inferior direito conforme páginas 03–12 do Manual D'Lamb
      doc.setFillColor(...brand.colors.primary);
      doc.rect(pageWidth - 4.5, pageHeight - 10, 4.5, 10, "F");
      doc.text(pageStr, pageWidth - margin, pageHeight - 6.2, { align: "right" });
    } else {
      doc.text(pageStr, pageWidth - margin, pageHeight - 6.2, { align: "right" });
    }
  }
}

export interface TabularPdfExportParams {
  brandId?: ReportBrandId | string | null;
  title: string;
  subtitle?: string;
  authorName?: string;
  filterSummary?: string;
  orientation?: "portrait" | "landscape";
  headers: string[];
  rows: (string | number)[][];
  kpis?: BrandedKpiItem[];
  fileNameSuffix: string;
  columnStyles?: Record<number, any>;
}

/**
 * Gerador tabular corporativo reutilizável em PDF respeitando o Manual da Marca escolhido.
 */
export async function exportTabularReportToPDF(params: TabularPdfExportParams): Promise<void> {
  const brand = resolveReportBrand(params.brandId);
  const logo = await loadReportBrandLogo(
    brand.headerStyle === "dark-banner" ? brand.logos.negative : brand.logos.positive
  );

  const { jsPDF } = await import("jspdf");
  const autoTableModule = await import("jspdf-autotable");
  const autoTable = (autoTableModule as any).default || autoTableModule;

  const doc = new jsPDF({
    orientation: params.orientation || "landscape",
    unit: "mm",
    format: "a4",
  });

  let cursorY = drawBrandedPdfHeader(doc, brand, logo, {
    title: params.title,
    subtitle: params.subtitle,
    authorName: params.authorName,
    totalLabel: `${params.rows.length} registros`,
  });

  if (params.kpis && params.kpis.length > 0) {
    cursorY = drawBrandedKpiCards(doc, brand, params.kpis, cursorY);
  }

  if (params.filterSummary) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(7.5);
    doc.setTextColor(...brand.colors.textMuted);
    doc.text(params.filterSummary, 14, cursorY + 1.5);
    cursorY += 4.5;
  }

  (autoTable as any)(doc, {
    head: [params.headers],
    body: params.rows,
    startY: cursorY,
    margin: { left: 14, right: 14, bottom: 16 },
    theme: "striped",
    styles: {
      font: "helvetica",
      fontSize: 7.2,
      cellPadding: 2.2,
      overflow: "linebreak",
      textColor: brand.colors.textDark,
      lineColor: brand.colors.divider,
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: brand.colors.tableHeadBg,
      textColor: brand.colors.tableHeadText,
      fontStyle: "bold",
      fontSize: 7.4,
      valign: "middle",
    },
    alternateRowStyles: {
      fillColor: brand.colors.tableAltRow,
    },
    ...(params.columnStyles ? { columnStyles: params.columnStyles } : {}),
  });

  drawBrandedPdfFooters(doc, brand);

  const today = new Date().toISOString().split("T")[0];
  doc.save(`${brand.filePrefix}_${params.fileNameSuffix}_${today}.pdf`);
}

export interface BrandedExcelParams {
  brandId?: ReportBrandId | string | null;
  reportTitle: string;
  sheetName: string;
  rows: Record<string, any>[];
  columnWidths?: number[];
  authorName?: string;
  filterSummary?: string;
  extraSummaryRows?: Array<{ Indicador: string; Valor: string | number }>;
  fileNameSuffix: string;
}

/**
 * Gerador corporativo Excel (.xlsx) com folha de Resumo Institucional da marca escolhida.
 */
export async function buildBrandedExcelWorkbook(params: BrandedExcelParams): Promise<void> {
  const brand = resolveReportBrand(params.brandId);
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();

  const wsData = XLSX.utils.json_to_sheet(params.rows);
  if (params.columnWidths && params.columnWidths.length > 0) {
    wsData["!cols"] = params.columnWidths.map((wch) => ({ wch }));
  } else if (params.rows.length > 0) {
    wsData["!cols"] = Object.keys(params.rows[0]).map((key) => ({
      wch: Math.min(42, Math.max(14, key.length + 6)),
    }));
  }
  XLSX.utils.book_append_sheet(wb, wsData, params.sheetName.slice(0, 31));

  const summaryRows = [
    { Indicador: "Identidade Visual / Marca", Valor: `${brand.name} — ${brand.tagline}` },
    { Indicador: "Manual Aplicado", Valor: brand.manualLabel },
    { Indicador: "Relatório", Valor: params.reportTitle },
    { Indicador: "Data de Extração", Valor: new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) },
    { Indicador: "Responsável", Valor: params.authorName || "Administrador" },
    { Indicador: "Filtros / Escopo", Valor: params.filterSummary || "Padrão completo" },
    { Indicador: "Total de Registros", Valor: params.rows.length },
    ...(params.extraSummaryRows || []),
  ];

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary["!cols"] = [{ wch: 34 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, "Resumo Institucional");

  const today = new Date().toISOString().split("T")[0];
  XLSX.writeFile(wb, `${brand.filePrefix}_${params.fileNameSuffix}_${today}.xlsx`);
}
