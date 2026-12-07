import fs from "fs";
import path from "path";
import { jsPDF } from "jspdf";
import "jspdf-autotable";
import { ReportBrandId, resolveReportBrand } from "@/lib/reportBrands";

export interface ManualPdfOptions {
  title: string;
  module: string;
  version: string;
  contentMarkdown: string;
  brandId?: ReportBrandId | string | null;
}

function loadServerBrandPngBase64(relativePublicPath: string): {
  dataUrl: string;
} | null {
  try {
    const cleanRel = relativePublicPath.replace(/^\/+/, "");
    const absPath = path.join(process.cwd(), "public", cleanRel);
    if (!fs.existsSync(absPath)) return null;
    const buf = fs.readFileSync(absPath);
    return { dataUrl: `data:image/png;base64,${buf.toString("base64")}` };
  } catch {
    return null;
  }
}

/**
 * Gera um arquivo PDF vetorial, pesquisável e profissional
 * utilizando o Manual de Marca escolhido (SyngeTI ou D'Lamb Sport).
 */
export function generateManualPdf(options: ManualPdfOptions): Uint8Array {
  const brand = resolveReportBrand(options.brandId);
  const logoFile =
    brand.headerStyle === "dark-banner" ? brand.logos.negative : brand.logos.positive;
  const logoData = loadServerBrandPngBase64(logoFile);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const primaryColor = brand.colors.primary;
  const secondaryColor = brand.colors.secondary;
  const darkTextColor = brand.colors.textDark;
  const mutedTextColor = brand.colors.textMuted;

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;

  // --- CABEÇALHO FIEL AO MANUAL DA MARCA ---
  if (brand.headerStyle === "editorial-light") {
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageWidth, 29, "F");
    doc.setFillColor(...primaryColor);
    doc.rect(0, 0, 4, 29, "F");
    doc.rect(0, 27.5, pageWidth, 1.3, "F");

    if (logoData) {
      // D'Lamb positive PNG ratio 1035/616 = 1.68; at width=30mm -> height=17.85mm (>= 26x15mm min)
      doc.addImage(logoData.dataUrl, "PNG", 9, 5, 30, 17.85, undefined, "FAST");
    } else {
      doc.setTextColor(...primaryColor);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.text(brand.name, margin, 14);
    }

    doc.setDrawColor(...secondaryColor);
    doc.setLineWidth(0.35);
    doc.line(43, 5, 43, 23);

    doc.setTextColor(...primaryColor);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("MANUAL OFICIAL • BASE DE CONHECIMENTO TI", 48, 12.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...secondaryColor);
    doc.text(brand.tagline, 48, 18);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...primaryColor);
    doc.text(`VERSÃO ${options.version.toUpperCase()}`, pageWidth - margin, 15, { align: "right" });
  } else {
    doc.setFillColor(...brand.colors.headerBg);
    doc.rect(0, 0, pageWidth, 25, "F");
    doc.setFillColor(...brand.colors.accentStripe);
    doc.rect(0, 25, pageWidth, 1.8, "F");

    if (logoData) {
      // SyngeTI PNG ratio 1398/383 = 3.65; at height=13.5mm -> width=49.3mm
      doc.addImage(logoData.dataUrl, "PNG", margin, 5.5, 49.3, 13.5, undefined, "FAST");
    } else {
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.text("SyngeTI", margin, 12);
    }

    doc.setTextColor(203, 213, 225);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.text("MANUAL OFICIAL • BASE DE CONHECIMENTO TI", margin + 56, 14.5);

    doc.setTextColor(...brand.colors.headerSubtitle);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text(`VERSÃO ${options.version.toUpperCase()}`, pageWidth - margin, 14.5, { align: "right" });
  }

  // --- TÍTULO PRINCIPAL ---
  let cursorY = 39;
  doc.setTextColor(...darkTextColor);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  const titleLines = doc.splitTextToSize(options.title, contentWidth);
  doc.text(titleLines, margin, cursorY);
  cursorY += titleLines.length * 7 + 2;

  // Linha divisória
  doc.setDrawColor(...brand.colors.divider);
  doc.setLineWidth(0.5);
  doc.line(margin, cursorY, pageWidth - margin, cursorY);
  cursorY += 6;

  // --- METADADOS (TAGS / MÓDULO) ---
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...mutedTextColor);
  doc.text(
    `Módulo: ${options.module.toUpperCase()} | Status: Publicado | Padrão: ${brand.name} (${brand.tagline})`,
    margin,
    cursorY
  );
  cursorY += 8;

  // --- PROCESSAMENTO DO CONTEÚDO MARKDOWN ---
  const lines = options.contentMarkdown.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i].trim();
    if (!rawLine) {
      cursorY += 3;
      continue;
    }

    if (cursorY > pageHeight - 25) {
      doc.addPage();
      if (brand.headerStyle === "editorial-light") {
        doc.setFillColor(...primaryColor);
        doc.rect(0, 0, 4, 10, "F");
        doc.rect(0, 8, pageWidth, 1, "F");
      } else {
        doc.setFillColor(...brand.colors.headerBg);
        doc.rect(0, 0, pageWidth, 7, "F");
        doc.setFillColor(...brand.colors.accentStripe);
        doc.rect(0, 7, pageWidth, 1.2, "F");
      }
      cursorY = 20;
    }

    if (rawLine.startsWith("# ")) {
      continue;
    } else if (rawLine.startsWith("### ") || rawLine.startsWith("## ")) {
      cursorY += 4;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(...primaryColor);
      const sectionTitle = rawLine.replace(/^###?\s+/, "");
      doc.text(sectionTitle, margin, cursorY);
      cursorY += 6;
    } else if (rawLine.startsWith("- ") || rawLine.startsWith("* ")) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(...darkTextColor);
      const bulletText = rawLine.replace(/^[-*]\s+/, "");
      const wrapped = doc.splitTextToSize(bulletText, contentWidth - 6);
      doc.setFillColor(...primaryColor);
      doc.circle(margin + 2, cursorY - 1, 0.8, "F");
      doc.text(wrapped, margin + 5, cursorY);
      cursorY += wrapped.length * 4.8;
    } else if (/^\d+\.\s/.test(rawLine)) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(...darkTextColor);
      const numMatch = rawLine.match(/^(\d+)\.\s+(.*)/);
      const num = numMatch ? numMatch[1] : "1";
      const itemText = numMatch ? numMatch[2] : rawLine;
      const wrapped = doc.splitTextToSize(itemText, contentWidth - 7);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...primaryColor);
      doc.text(`${num}.`, margin, cursorY);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...darkTextColor);
      doc.text(wrapped, margin + 6, cursorY);
      cursorY += wrapped.length * 4.8;
    } else if (rawLine.startsWith("---")) {
      cursorY += 2;
      doc.setDrawColor(...brand.colors.divider);
      doc.line(margin, cursorY, pageWidth - margin, cursorY);
      cursorY += 4;
    } else {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(...darkTextColor);
      const cleanLine = rawLine.replace(/\*\*(.*?)\*\*/g, "$1").replace(/`(.*?)`/g, "$1");
      const wrapped = doc.splitTextToSize(cleanLine, contentWidth);
      doc.text(wrapped, margin, cursorY);
      cursorY += wrapped.length * 4.8;
    }
  }

  // --- RODAPÉ EM TODAS AS PÁGINAS ---
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...brand.colors.divider);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...mutedTextColor);
    doc.text(brand.footerText, margin, pageHeight - 7);
    doc.text(`Página ${p} de ${totalPages}`, pageWidth - margin, pageHeight - 7, { align: "right" });

    if (brand.headerStyle === "editorial-light") {
      doc.setFillColor(...primaryColor);
      doc.rect(pageWidth - 4.5, pageHeight - 10, 4.5, 10, "F");
    }
  }

  const arrayBuffer = doc.output("arraybuffer");
  return new Uint8Array(arrayBuffer);
}

/**
 * Calcula ou estima com precisão a quantidade de páginas A4 geradas para um manual.
 */
export function estimateManualPdfPages(markdown?: string | null): number {
  if (!markdown) return 1;
  const lines = markdown.split("\n");
  let totalHeightMm = 45;

  for (const line of lines) {
    const raw = line.trim();
    if (!raw) {
      totalHeightMm += 3;
    } else if (raw.startsWith("### ") || raw.startsWith("## ")) {
      totalHeightMm += 10;
    } else if (raw.startsWith("- ") || raw.startsWith("* ") || /^\d+\.\s/.test(raw)) {
      totalHeightMm += 6;
    } else {
      totalHeightMm += 5;
    }
  }

  const estimated = Math.ceil(totalHeightMm / 260);
  return Math.max(1, estimated);
}
