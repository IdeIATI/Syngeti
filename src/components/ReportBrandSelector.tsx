"use client";

import { Check, Palette } from "lucide-react";
import {
  REPORT_BRAND_MANUALS,
  ReportBrandId,
  setStoredReportBrandId,
} from "@/lib/reportBrands";

interface ReportBrandSelectorProps {
  value: ReportBrandId;
  onChange: (brandId: ReportBrandId) => void;
  compact?: boolean;
  label?: string;
  className?: string;
}

export default function ReportBrandSelector({
  value,
  onChange,
  compact = false,
  label = "Manual da Marca do Relatório",
  className = "",
}: ReportBrandSelectorProps) {
  const handleSelect = (id: ReportBrandId) => {
    setStoredReportBrandId(id);
    onChange(id);
  };

  if (compact) {
    return (
      <div className={`inline-flex items-center gap-1.5 flex-wrap ${className}`}>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground mr-0.5">
          <Palette className="w-3.5 h-3.5 text-primary" />
          <span>Marca:</span>
        </span>
        <div
          role="radiogroup"
          aria-label={label}
          className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-surface-elevated border border-border"
        >
          {REPORT_BRAND_MANUALS.map((brand) => {
            const active = brand.id === value;
            return (
              <button
                key={brand.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => handleSelect(brand.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  active
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-surface"
                }`}
                title={`${brand.manualLabel} — ${brand.tagline}`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full border border-white/30 shrink-0"
                  style={{ backgroundColor: brand.swatches[0] }}
                />
                <span>{brand.shortName}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className={className}>
      {label && (
        <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-2">
          {label}
        </label>
      )}
      <div
        role="radiogroup"
        aria-label={label}
        className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
      >
        {REPORT_BRAND_MANUALS.map((brand) => {
          const active = brand.id === value;
          const isDarkBg = brand.headerStyle === "dark-banner";
          return (
            <button
              key={brand.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => handleSelect(brand.id)}
              className={`relative flex items-center gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                active
                  ? "border-primary bg-primary/10 ring-1 ring-primary shadow-xs"
                  : "border-border bg-surface-elevated/60 hover:bg-surface-hover"
              }`}
            >
              <div
                className="w-24 h-12 rounded-lg border border-border/70 flex items-center justify-center p-1.5 shrink-0 overflow-hidden"
                style={{
                  backgroundColor: isDarkBg ? "#0A1C2E" : "#FFFFFF",
                }}
              >
                <img
                  src={isDarkBg ? brand.logos.negative : brand.logos.positive}
                  alt={brand.name}
                  className="max-w-full max-h-full object-contain"
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-xs text-foreground truncate">
                    {brand.name}
                  </span>
                  {active && (
                    <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-primary text-primary-foreground shrink-0">
                      <Check className="w-2.5 h-2.5" />
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                  {brand.tagline}
                </p>
                <div className="flex items-center gap-1.5 mt-1.5">
                  {brand.swatches.slice(0, 2).map((hex) => (
                    <span
                      key={hex}
                      className="inline-flex items-center gap-1 text-[9px] font-mono text-muted-foreground"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-xs border border-border/60"
                        style={{ backgroundColor: hex }}
                      />
                      {hex}
                    </span>
                  ))}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
