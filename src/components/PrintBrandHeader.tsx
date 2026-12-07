"use client";

import { useState, useEffect } from "react";
import {
  ReportBrandId,
  getStoredReportBrandId,
  resolveReportBrand,
} from "@/lib/reportBrands";

interface PrintBrandHeaderProps {
  brandId?: ReportBrandId;
  title: string;
  subtitle?: string;
  extraMeta?: string;
}

export default function PrintBrandHeader({
  brandId,
  title,
  subtitle,
  extraMeta,
}: PrintBrandHeaderProps) {
  const [storedId, setStoredId] = useState<ReportBrandId>("syngeti");

  useEffect(() => {
    setStoredId(getStoredReportBrandId());
  }, []);

  const brand = resolveReportBrand(brandId || storedId);
  const primaryHex = brand.swatches[0];
  const secondaryHex = brand.swatches[1];
  const isDlamb = brand.id === "dlamb";

  return (
    <div
      className="hidden print:flex items-center justify-between gap-6 p-5 bg-white text-slate-900 mb-4"
      style={{
        borderLeft: isDlamb ? `6px solid ${primaryHex}` : undefined,
        borderBottom: `3px solid ${primaryHex}`,
      }}
    >
      <div className="flex items-center gap-5">
        <div className="p-2 flex items-center justify-center shrink-0 bg-white">
          <img
            src={brand.logos.positive}
            alt={brand.name}
            style={{ minWidth: "120px", height: "54px", objectFit: "contain" }}
          />
        </div>
        <div
          className="pl-4"
          style={{ borderLeft: `1px solid ${secondaryHex}` }}
        >
          <h1
            className="text-lg font-bold tracking-tight"
            style={{ color: isDlamb ? primaryHex : "#0A1C2E" }}
          >
            {title}
          </h1>
          <p className="text-xs font-medium" style={{ color: secondaryHex }}>
            {subtitle || brand.tagline}
          </p>
        </div>
      </div>

      <div className="text-right text-[11px] leading-relaxed" style={{ color: secondaryHex }}>
        <div>
          Emissão: {new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
        </div>
        {extraMeta && <div className="font-semibold text-slate-800">{extraMeta}</div>}
        <div className="text-[10px]">{brand.manualLabel}</div>
      </div>
    </div>
  );
}
