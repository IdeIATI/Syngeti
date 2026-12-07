"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, AlertCircle } from "lucide-react";

type Entity = { id: string; name?: string; corporate_name?: string; trade_name?: string };
type UserEntity = { id: string; name: string };

export interface AssetCloneSource {
  id: string;
  code: string;
  name: string;
}

export default function AssetForm({
  companies,
  locations,
  departments,
  users,
  initialData,
  assetId,
  cloneSource = null,
}: {
  companies: Entity[];
  locations: Entity[];
  departments: Entity[];
  users?: UserEntity[];
  initialData?: any;
  assetId?: string;
  cloneSource?: AssetCloneSource | null;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);

  const initialDeviceSpecs =
    initialData?.type === "NETWORK"
      ? initialData?.network_device
      : initialData?.type === "PRINTER"
        ? initialData?.printer
        : initialData?.computer;

  const [formData, setFormData] = useState({
    name: initialData?.name || "",
    type: initialData?.type || "COMPUTER",
    asset_tag: cloneSource ? "" : (initialData?.asset_tag || ""),
    manufacturer: initialData?.manufacturer || "",
    model: initialData?.model || "",
    serial_number: cloneSource ? "" : (initialData?.serial_number || ""),
    status: initialData?.status || "IN_USE",
    company_id: initialData?.company_id || companies[0]?.id || "",
    location_id: initialData?.location_id || "",
    department_id: initialData?.department_id || "",
    user_id: initialData?.user_id || "",
    purchase_date: initialData?.purchase_date ? new Date(initialData.purchase_date).toISOString().split("T")[0] : "",
    warranty_end: initialData?.warranty_end ? new Date(initialData.warranty_end).toISOString().split("T")[0] : "",
    purchase_value: initialData?.purchase_value || "",
    notes: initialData?.notes || "",

    // Especificações Técnicas (Computador, Rede e Impressora)
    hostname: cloneSource ? "" : (initialData?.computer?.hostname || ""),
    ip_address: cloneSource ? "" : (initialDeviceSpecs?.ip_address || ""),
    mac_address: cloneSource ? "" : (initialDeviceSpecs?.mac_address || ""),
    os_name: initialData?.computer?.os_name || "",
    os_version: initialData?.computer?.os_version || "",
    processor: initialData?.computer?.processor || "",
    memory_mb: initialData?.computer?.memory_mb || "",
    storage_gb: initialData?.computer?.storage_gb || "",
    device_type: initialData?.computer?.device_type || "DESKTOP",
    domain_workgroup: initialData?.computer?.domain_workgroup || "WORKGROUP",
    physical_location: initialData?.computer?.physical_location || "",
    firmware: initialData?.network_device?.firmware || "",
    port_count: initialData?.network_device?.port_count || "",
    is_network: initialData?.printer?.is_network !== undefined ? Boolean(initialData.printer.is_network) : true,
  });

  const clearErrorForField = (field: string) => {
    if (errorField === field) {
      setErrorField(null);
      setSubmitError(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setErrorField(null);

    if (cloneSource && !formData.asset_tag.trim()) {
      setErrorField("asset_tag");
      setSubmitError("Informe um código patrimonial único para o equipamento clonado.");
      return;
    }

    setLoading(true);

    try {
      const url = assetId ? `/api/assets/${assetId}` : "/api/assets";
      const method = assetId ? "PUT" : "POST";

      const payload = {
        ...formData,
        strict_validation: true,
        is_clone: Boolean(cloneSource),
        cloned_from_id: cloneSource?.id || null,
      };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const responseData = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (responseData.field) setErrorField(responseData.field);
        setSubmitError(responseData.error || "Falha ao salvar equipamento");
        setLoading(false);
        return;
      }

      if (assetId) {
        router.push("/cmdb");
      } else {
        const createdCode = responseData.asset_tag || responseData.internal_id || formData.name;
        const params = new URLSearchParams({ created: createdCode });
        if (cloneSource?.code) {
          params.set("clonedFrom", cloneSource.code);
        }
        router.push(`/cmdb?${params.toString()}`);
      }
      router.refresh();
    } catch (error: any) {
      setSubmitError(error.message || "Erro ao salvar equipamento");
      setLoading(false);
    }
  };

  const inputBorder = (field: string) =>
    errorField === field
      ? "border-danger ring-1 ring-danger"
      : "border-border focus:ring-primary focus:border-primary";

  return (
    <form onSubmit={handleSubmit} className="bg-card shadow-sm border border-border rounded-xl p-6 space-y-8">
      {/* Banner de Clonagem */}
      {cloneSource && (
        <div className="p-4 rounded-xl bg-primary-soft/60 border border-primary/25 flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-primary/15 text-primary flex items-center justify-center shrink-0">
            <Copy className="w-4 h-4" />
          </div>
          <div className="text-xs leading-relaxed">
            <p className="font-bold text-foreground text-sm">
              Novo equipamento a partir de {cloneSource.code} ({cloneSource.name})
            </p>
            <p className="text-text-secondary mt-0.5">
              Dados técnicos e especificações foram pré-preenchidos para edição. Patrimônio, número de série, hostname, IP e MAC foram limpos para evitar duplicidade; históricos de manutenção, chamados, movimentações e credenciais não foram copiados.
            </p>
          </div>
        </div>
      )}

      {submitError && (
        <div className="p-3.5 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs sm:text-sm font-semibold flex items-center gap-2.5" role="alert">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Identificação Patrimonial */}
      <div>
        <h3 className="text-lg font-semibold text-foreground mb-4 border-b border-border pb-2">Identificação Patrimonial</h3>
        <div className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-foreground">Nome do Equipamento *</label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => {
                clearErrorForField("name");
                setFormData({ ...formData, name: e.target.value });
              }}
              className={`mt-2 block w-full rounded-md border bg-background px-3 py-2 text-foreground sm:text-sm ${inputBorder("name")}`}
              placeholder="Ex: Notebook Dell Inspiron"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground">
              Patrimônio {cloneSource ? "*" : ""}
            </label>
            <input
              type="text"
              required={Boolean(cloneSource)}
              value={formData.asset_tag}
              onChange={(e) => {
                clearErrorForField("asset_tag");
                setFormData({ ...formData, asset_tag: e.target.value });
              }}
              className={`mt-2 block w-full rounded-md border bg-background px-3 py-2 text-foreground sm:text-sm ${inputBorder("asset_tag")}`}
              placeholder="Ex: PAT-001"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground">Categoria *</label>
            <select
              value={formData.type}
              onChange={(e) => setFormData({ ...formData, type: e.target.value })}
              className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm"
            >
              <option value="COMPUTER">Computador / Notebook</option>
              <option value="MONITOR">Monitor</option>
              <option value="PRINTER">Impressora</option>
              <option value="NETWORK">Equipamento de Rede</option>
              <option value="OTHER">Outros Diversos</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground">Fabricante</label>
            <input
              type="text"
              value={formData.manufacturer}
              onChange={(e) => setFormData({ ...formData, manufacturer: e.target.value })}
              className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm"
              placeholder="Ex: Dell, HP"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground">Modelo</label>
            <input
              type="text"
              value={formData.model}
              onChange={(e) => setFormData({ ...formData, model: e.target.value })}
              className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm"
              placeholder="Ex: Inspiron 15"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground">Número de Série</label>
            <input
              type="text"
              value={formData.serial_number}
              onChange={(e) => {
                clearErrorForField("serial_number");
                setFormData({ ...formData, serial_number: e.target.value });
              }}
              className={`mt-2 block w-full rounded-md border bg-background px-3 py-2 text-foreground sm:text-sm ${inputBorder("serial_number")}`}
              placeholder="Ex: S/N 123456"
            />
          </div>
        </div>
      </div>

      {/* Responsabilidade e Localização */}
      <div>
        <h3 className="text-lg font-semibold text-foreground mb-4 border-b border-border pb-2">Responsabilidade e Localização</h3>
        <div className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-foreground">Usuário Responsável</label>
            <select
              value={formData.user_id}
              onChange={(e) => setFormData({ ...formData, user_id: e.target.value })}
              className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm"
            >
              <option value="">Não atribuído</option>
              {users?.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground">Departamento / Setor</label>
            <select
              value={formData.department_id}
              onChange={(e) => setFormData({ ...formData, department_id: e.target.value })}
              className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm"
            >
              <option value="">Selecione...</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground">Localização Física</label>
            <select
              value={formData.location_id}
              onChange={(e) => setFormData({ ...formData, location_id: e.target.value })}
              className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm"
            >
              <option value="">Selecione...</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground">Empresa Contábil *</label>
            <select
              required
              value={formData.company_id}
              onChange={(e) => setFormData({ ...formData, company_id: e.target.value })}
              className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm"
            >
              <option value="">Selecione...</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name || c.trade_name || c.corporate_name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Especificações Técnicas (Computador/Notebook/Servidor) */}
      {formData.type === "COMPUTER" && (
        <div>
          <h3 className="text-lg font-semibold text-foreground mb-4 border-b border-border pb-2">Informações Técnicas</h3>
          <div className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-3">
            <div>
              <label className="block text-sm font-medium text-foreground">Hostname</label>
              <input
                type="text"
                value={formData.hostname}
                onChange={(e) => {
                  clearErrorForField("hostname");
                  setFormData({ ...formData, hostname: e.target.value });
                }}
                className={`mt-2 block w-full rounded-md border bg-background px-3 py-2 text-foreground sm:text-sm ${inputBorder("hostname")}`}
                placeholder="Ex: PC-TI-001"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground">Endereço IP</label>
              <input
                type="text"
                value={formData.ip_address}
                onChange={(e) => {
                  clearErrorForField("ip_address");
                  setFormData({ ...formData, ip_address: e.target.value });
                }}
                className={`mt-2 block w-full rounded-md border bg-background px-3 py-2 text-foreground sm:text-sm ${inputBorder("ip_address")}`}
                placeholder="192.168.1.x"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground">Endereço MAC</label>
              <input
                type="text"
                value={formData.mac_address}
                onChange={(e) => {
                  clearErrorForField("mac_address");
                  setFormData({ ...formData, mac_address: e.target.value });
                }}
                className={`mt-2 block w-full rounded-md border bg-background px-3 py-2 text-foreground sm:text-sm ${inputBorder("mac_address")}`}
                placeholder="00:00:00:00:00:00"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground">Tipo de Dispositivo</label>
              <select
                value={formData.device_type}
                onChange={(e) => setFormData({ ...formData, device_type: e.target.value })}
                className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm"
              >
                <option value="DESKTOP">Desktop</option>
                <option value="NOTEBOOK">Notebook</option>
                <option value="MINI_PC">Mini PC</option>
                <option value="ALL_IN_ONE">All-in-One</option>
                <option value="SERVER">Servidor</option>
                <option value="OUTRO">Outro</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground">Sistema Operacional</label>
              <input
                type="text"
                value={formData.os_name}
                onChange={(e) => setFormData({ ...formData, os_name: e.target.value })}
                className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm"
                placeholder="Windows 11, Ubuntu"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground">Versão do SO</label>
              <input
                type="text"
                value={formData.os_version}
                onChange={(e) => setFormData({ ...formData, os_version: e.target.value })}
                className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm"
                placeholder="Ex: 23H2 / 24.04"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground">Processador</label>
              <input
                type="text"
                value={formData.processor}
                onChange={(e) => setFormData({ ...formData, processor: e.target.value })}
                className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm"
                placeholder="Intel i5 11ª Gen"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground">Memória RAM (MB)</label>
              <input
                type="number"
                value={formData.memory_mb}
                onChange={(e) => setFormData({ ...formData, memory_mb: e.target.value })}
                className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm"
                placeholder="Ex: 8192 (para 8GB)"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground">Armazenamento (GB)</label>
              <input
                type="number"
                value={formData.storage_gb}
                onChange={(e) => setFormData({ ...formData, storage_gb: e.target.value })}
                className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm"
                placeholder="Ex: 512"
              />
            </div>
          </div>
        </div>
      )}

      {/* Especificações Técnicas (Rede) */}
      {formData.type === "NETWORK" && (
        <div>
          <h3 className="text-lg font-semibold text-foreground mb-4 border-b border-border pb-2">Informações de Rede</h3>
          <div className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-foreground">Endereço IP</label>
              <input
                type="text"
                value={formData.ip_address}
                onChange={(e) => {
                  clearErrorForField("ip_address");
                  setFormData({ ...formData, ip_address: e.target.value });
                }}
                className={`mt-2 block w-full rounded-md border bg-background px-3 py-2 text-foreground sm:text-sm ${inputBorder("ip_address")}`}
                placeholder="192.168.1.x"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground">Endereço MAC</label>
              <input
                type="text"
                value={formData.mac_address}
                onChange={(e) => {
                  clearErrorForField("mac_address");
                  setFormData({ ...formData, mac_address: e.target.value });
                }}
                className={`mt-2 block w-full rounded-md border bg-background px-3 py-2 text-foreground sm:text-sm ${inputBorder("mac_address")}`}
                placeholder="00:00:00:00:00:00"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground">Firmware</label>
              <input
                type="text"
                value={formData.firmware}
                onChange={(e) => setFormData({ ...formData, firmware: e.target.value })}
                className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground sm:text-sm"
                placeholder="Ex: v7.14.2"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground">Quantidade de Portas</label>
              <input
                type="number"
                value={formData.port_count}
                onChange={(e) => setFormData({ ...formData, port_count: e.target.value })}
                className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground sm:text-sm"
                placeholder="Ex: 24"
              />
            </div>
          </div>
        </div>
      )}

      {/* Especificações Técnicas (Impressora) */}
      {formData.type === "PRINTER" && (
        <div>
          <h3 className="text-lg font-semibold text-foreground mb-4 border-b border-border pb-2">Informações da Impressora</h3>
          <div className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-3">
            <div>
              <label className="block text-sm font-medium text-foreground">Endereço IP</label>
              <input
                type="text"
                value={formData.ip_address}
                onChange={(e) => {
                  clearErrorForField("ip_address");
                  setFormData({ ...formData, ip_address: e.target.value });
                }}
                className={`mt-2 block w-full rounded-md border bg-background px-3 py-2 text-foreground sm:text-sm ${inputBorder("ip_address")}`}
                placeholder="192.168.1.x"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground">Endereço MAC</label>
              <input
                type="text"
                value={formData.mac_address}
                onChange={(e) => {
                  clearErrorForField("mac_address");
                  setFormData({ ...formData, mac_address: e.target.value });
                }}
                className={`mt-2 block w-full rounded-md border bg-background px-3 py-2 text-foreground sm:text-sm ${inputBorder("mac_address")}`}
                placeholder="00:00:00:00:00:00"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(formData.is_network)}
                  onChange={(e) => setFormData({ ...formData, is_network: e.target.checked })}
                  className="rounded border-border text-primary focus:ring-primary"
                />
                <span>Impressora em Rede</span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Aquisição e Manutenção */}
      <div>
        <h3 className="text-lg font-semibold text-foreground mb-4 border-b border-border pb-2">Aquisição e Ciclo de Vida</h3>
        <div className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-3">
          <div>
            <label className="block text-sm font-medium text-foreground">Status Operacional *</label>
            <select
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value })}
              className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm font-semibold"
            >
              <option value="IN_USE">Em Uso</option>
              <option value="IN_STOCK">Em Estoque (Disponível)</option>
              <option value="MAINTENANCE">Em Manutenção</option>
              <option value="RETIRED">Desativado / Baixado</option>
              <option value="LOST">Extraviado</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground">Data de Aquisição</label>
            <input
              type="date"
              value={formData.purchase_date}
              onChange={(e) => setFormData({ ...formData, purchase_date: e.target.value })}
              className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground">Fim da Garantia</label>
            <input
              type="date"
              value={formData.warranty_end}
              onChange={(e) => setFormData({ ...formData, warranty_end: e.target.value })}
              className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-sm font-medium text-foreground">Observações</label>
            <textarea
              rows={3}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm"
              placeholder="Observações de uso, condições físicas, etc..."
            ></textarea>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-x-4 border-t border-border pt-6">
        <button
          type="button"
          onClick={() => router.push("/cmdb")}
          className="px-4 py-2 rounded-lg border border-border text-sm font-semibold text-foreground hover:bg-surface-2 transition-colors cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-primary px-6 py-2 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 cursor-pointer"
        >
          {loading
            ? "Salvando..."
            : assetId
              ? "Atualizar Equipamento"
              : cloneSource
                ? "Salvar novo registro"
                : "Cadastrar Equipamento"}
        </button>
      </div>
    </form>
  );
}
