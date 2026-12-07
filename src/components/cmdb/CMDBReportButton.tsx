"use client";

import { useState, useEffect } from "react";
import {
  FileText,
  FileSpreadsheet,
  Table as TableIcon,
  Download,
  X,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import ReportBrandSelector from "@/components/ReportBrandSelector";
import { ReportBrandId, getStoredReportBrandId, resolveReportBrand } from "@/lib/reportBrands";
import { buildBrandedExcelWorkbook, exportTabularReportToPDF } from "@/lib/reportPdfEngine";
import { formatMemoryFromMb } from "@/lib/assetMemory";

interface AssetExportItem {
  id: string;
  internal_id: string;
  asset_tag?: string | null;
  name: string;
  type: string;
  status: string;
  manufacturer?: string | null;
  model?: string | null;
  serial_number?: string | null;
  responsible_name?: string | null;
  user?: { name?: string | null } | null;
  department?: { name?: string | null } | null;
  location?: { name?: string | null } | null;
  computer?: {
    hostname?: string | null;
    ip_address?: string | null;
    mac_address?: string | null;
    os_name?: string | null;
    os_version?: string | null;
    memory_mb?: number | null;
    storage_gb?: number | null;
    device_type?: string | null;
  } | null;
  network_device?: {
    ip_address?: string | null;
    mac_address?: string | null;
  } | null;
  printer?: {
    ip_address?: string | null;
    mac_address?: string | null;
  } | null;
}

const ASSET_STATUS_PT: Record<string, string> = {
  IN_USE: "Em Uso",
  IN_STOCK: "Em Estoque",
  MAINTENANCE: "Manutenção",
  RETIRED: "Baixado",
  LOST: "Extraviado",
};

export default function CMDBReportButton({ currentUserName }: { currentUserName?: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [brandId, setBrandId] = useState<ReportBrandId>("syngeti");
  const [format, setFormat] = useState<"PDF" | "XLSX" | "CSV">("PDF");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [exporting, setExporting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    setBrandId(getStoredReportBrandId());
  }, [isOpen]);

  const handleExport = async () => {
    setExporting(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/assets", { cache: "no-store" });
      if (!res.ok) throw new Error("Não foi possível consultar o inventário de equipamentos.");
      const allAssets: AssetExportItem[] = await res.json();

      const filtered = allAssets.filter((a) => {
        if (statusFilter !== "ALL" && a.status !== statusFilter) return false;
        if (typeFilter !== "ALL" && a.type !== typeFilter) return false;
        return true;
      });

      if (filtered.length === 0) {
        setFeedback({ type: "error", text: "Nenhum equipamento encontrado com os filtros selecionados." });
        setExporting(false);
        return;
      }

      const rowsObjects = filtered.map((a) => {
        const ip = a.computer?.ip_address || a.network_device?.ip_address || a.printer?.ip_address || "-";
        const mac = a.computer?.mac_address || a.network_device?.mac_address || a.printer?.mac_address || "-";
        const ram = a.computer?.memory_mb ? formatMemoryFromMb(a.computer.memory_mb) : "-";
        const resp = a.user?.name || (a.responsible_name ? `${a.responsible_name} (Manual)` : "Não atribuído");

        return {
          Patrimonio: a.asset_tag || a.internal_id,
          Codigo: a.internal_id,
          Equipamento: a.name,
          Categoria: a.type,
          Fabricante_Modelo: `${a.manufacturer || ""} ${a.model || ""}`.trim() || "-",
          Serial: a.serial_number || "-",
          Hostname_IP: a.computer?.hostname ? `${a.computer.hostname} (${ip})` : ip,
          MAC: mac,
          SO_RAM: a.computer
            ? `${a.computer.os_name || "-"} / ${ram}`
            : "-",
          Status: ASSET_STATUS_PT[a.status] || a.status,
          Responsavel: resp,
          Setor_Local: [a.department?.name, a.location?.name].filter(Boolean).join(" / ") || "-",
        };
      });

      const filterText = [
        statusFilter !== "ALL" ? `Status: ${ASSET_STATUS_PT[statusFilter] || statusFilter}` : null,
        typeFilter !== "ALL" ? `Tipo: ${typeFilter}` : null,
      ]
        .filter(Boolean)
        .join(" • ") || "Todos os equipamentos cadastrados";

      if (format === "PDF") {
        const inUse = filtered.filter((a) => a.status === "IN_USE").length;
        const inStock = filtered.filter((a) => a.status === "IN_STOCK").length;
        const maintenance = filtered.filter((a) => a.status === "MAINTENANCE").length;

        await exportTabularReportToPDF({
          brandId,
          title: "RELATÓRIO DE INVENTÁRIO DE EQUIPAMENTOS (CMDB)",
          subtitle: "Ativos Corporativos, Rede e Especificações Técnicas",
          authorName: currentUserName || "Administrador",
          filterSummary: filterText,
          headers: [
            "PATRIMÔNIO",
            "EQUIPAMENTO",
            "CATEG.",
            "FABRICANTE / MODELO",
            "HOSTNAME / IP",
            "SO / RAM",
            "STATUS",
            "RESPONSÁVEL / LOCAL",
          ],
          rows: rowsObjects.map((r) => [
            r.Patrimonio,
            r.Equipamento,
            r.Categoria,
            r.Fabricante_Modelo,
            r.Hostname_IP,
            r.SO_RAM,
            r.Status,
            `${r.Responsavel}\n${r.Setor_Local}`,
          ]),
          kpis: [
            { label: "TOTAL DE ATIVOS", value: filtered.length },
            { label: "EM USO", value: inUse },
            { label: "EM ESTOQUE", value: inStock },
            { label: "MANUTENÇÃO", value: maintenance },
          ],
          fileNameSuffix: "inventario_cmdb",
        });
      } else if (format === "XLSX") {
        await buildBrandedExcelWorkbook({
          brandId,
          reportTitle: "Relatório de Inventário Corporativo (CMDB)",
          sheetName: "Inventario_CMDB",
          rows: rowsObjects,
          authorName: currentUserName || "Administrador",
          filterSummary: filterText,
          fileNameSuffix: "inventario_cmdb",
        });
      } else {
        const brand = resolveReportBrand(brandId);
        const XLSX = await import("xlsx");
        const ws = XLSX.utils.json_to_sheet(rowsObjects);
        const csvOutput = XLSX.utils.sheet_to_csv(ws, { FS: ";" });
        const blob = new Blob(["\uFEFF" + csvOutput], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.setAttribute(
          "download",
          `${brand.filePrefix}_inventario_cmdb_${new Date().toISOString().slice(0, 10)}.csv`
        );
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }

      setFeedback({
        type: "success",
        text: `Relatório ${format} gerado com ${filtered.length} equipamentos!`,
      });
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Erro ao gerar relatório." });
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setFeedback(null);
          setIsOpen(true);
        }}
        className="border border-border bg-surface-hover text-foreground px-4 py-2.5 rounded-lg text-sm font-semibold hover:border-primary/40 transition-colors shadow-sm flex items-center gap-2 cursor-pointer"
        title="Exportar relatório do inventário seguindo o manual da marca"
      >
        <FileText className="w-4 h-4 text-primary" />
        Relatórios
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
          onClick={() => setIsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cmdb-report-modal-title"
            className="w-full max-w-xl bg-surface border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-border bg-surface-elevated/40 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
                  <Download className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="cmdb-report-modal-title" className="text-base font-bold text-foreground">
                    Relatório de Inventário (CMDB)
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Escolha o manual da marca e o formato oficial de saída.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-elevated cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-xs">
              <ReportBrandSelector
                value={brandId}
                onChange={setBrandId}
                label="1. Manual da Marca do Relatório"
              />

              <div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-2">
                  2. Formato de Saída
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "PDF", label: "PDF Oficial", icon: FileText, color: "text-danger" },
                    { id: "XLSX", label: "Excel (.xlsx)", icon: FileSpreadsheet, color: "text-success" },
                    { id: "CSV", label: "CSV (pt-BR)", icon: TableIcon, color: "text-info" },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = format === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFormat(opt.id as any)}
                        className={`flex flex-col items-center justify-center p-2.5 rounded-xl border transition-all cursor-pointer ${
                          active
                            ? "border-primary bg-primary/10 ring-1 ring-primary text-foreground"
                            : "border-border bg-surface-elevated text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Icon className={`w-5 h-5 mb-1 ${opt.color}`} />
                        <span className="font-bold text-xs">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-muted-foreground uppercase mb-1">
                    Categoria
                  </label>
                  <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-xs"
                  >
                    <option value="ALL">Todas as categorias</option>
                    <option value="COMPUTER">Computador / Notebook</option>
                    <option value="MONITOR">Monitor</option>
                    <option value="PRINTER">Impressora</option>
                    <option value="NETWORK">Rede</option>
                    <option value="OTHER">Outros</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-muted-foreground uppercase mb-1">
                    Status
                  </label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-xs"
                  >
                    <option value="ALL">Todos os status</option>
                    <option value="IN_USE">Em Uso</option>
                    <option value="IN_STOCK">Em Estoque</option>
                    <option value="MAINTENANCE">Manutenção</option>
                    <option value="RETIRED">Baixado</option>
                    <option value="LOST">Extraviado</option>
                  </select>
                </div>
              </div>

              {feedback && (
                <div
                  className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-medium ${
                    feedback.type === "success"
                      ? "bg-success/10 border-success/30 text-success"
                      : "bg-danger/10 border-danger/30 text-danger"
                  }`}
                >
                  {feedback.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-border bg-surface-elevated/40 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={handleExport}
                className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2 rounded-xl text-xs font-bold hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
              >
                {exporting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Gerando...
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    Gerar Relatório ({format})
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
