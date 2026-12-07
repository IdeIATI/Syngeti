"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Copy, AlertCircle, CheckCircle2, Info, UserCheck, UserPen } from "lucide-react";
import CreatableSelect, { CreatableSelectOption } from "@/components/CreatableSelect";
import { LocationQuickModal, CompanyQuickModal } from "@/components/cmdb/AssetQuickModals";
import { memoryMbToGbDisplay } from "@/lib/assetMemory";
import { validateAssetTechnicalFields } from "@/lib/assetTechnicalValidation";
import { DEFAULT_DEVICE_TYPES, DEFAULT_OPERATING_SYSTEMS } from "@/lib/assetOptionDefaults";
import { areStringsEquivalent } from "@/lib/normalize";
import { formatCnpj } from "@/lib/cnpj";

type CompanyEntity = {
  id: string;
  name?: string;
  corporate_name?: string;
  trade_name?: string;
  cnpj?: string | null;
};

type LocationEntity = { id: string; name?: string; company_id?: string };
type DepartmentEntity = { id: string; name?: string; company_id?: string; location_id?: string | null };
type UserEntity = { id: string; name: string; email?: string | null };
type ManualResponsibleEntity = { name: string; sublabel?: string | null };
type OptionEntity = { value: string; label: string };

export interface AssetCloneSource {
  id: string;
  code: string;
  name: string;
}

export default function AssetForm({
  companies,
  locations,
  departments,
  users = [],
  manualResponsibles = [],
  deviceTypes = DEFAULT_DEVICE_TYPES,
  operatingSystems = DEFAULT_OPERATING_SYSTEMS,
  canCreateCatalog = true,
  canCreateCompany = false,
  initialData,
  assetId,
  cloneSource = null,
}: {
  companies: CompanyEntity[];
  locations: LocationEntity[];
  departments: DepartmentEntity[];
  users?: UserEntity[];
  manualResponsibles?: ManualResponsibleEntity[];
  deviceTypes?: OptionEntity[];
  operatingSystems?: OptionEntity[];
  canCreateCatalog?: boolean;
  canCreateCompany?: boolean;
  initialData?: any;
  assetId?: string;
  cloneSource?: AssetCloneSource | null;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [inlineFeedback, setInlineFeedback] = useState<string | null>(null);

  // Modais compactos para cadastro sem sair da tela
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [locationModalSeed, setLocationModalSeed] = useState("");
  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [companyModalSeed, setCompanyModalSeed] = useState("");

  // Listas locais atualizadas dinamicamente após inclusões (sem recarregar a página)
  const [companiesList, setCompaniesList] = useState<CompanyEntity[]>(companies);
  const [locationsList, setLocationsList] = useState<LocationEntity[]>(locations);
  const [departmentsList, setDepartmentsList] = useState<DepartmentEntity[]>(departments);
  const [manualRespList, setManualRespList] = useState<ManualResponsibleEntity[]>(() => {
    const initial = [...manualResponsibles];
    const seedManual = initialData?.responsible_name?.trim();
    if (seedManual && !initial.some((m) => areStringsEquivalent(m.name, seedManual))) {
      initial.push({ name: seedManual, sublabel: "Responsável manual" });
    }
    return initial;
  });
  const [deviceTypesList, setDeviceTypesList] = useState<OptionEntity[]>(() => {
    const base = deviceTypes.length > 0 ? [...deviceTypes] : [...DEFAULT_DEVICE_TYPES];
    const cur = initialData?.computer?.device_type?.trim();
    if (cur && !base.some((d) => areStringsEquivalent(d.value, cur) || areStringsEquivalent(d.label, cur))) {
      base.push({ value: cur, label: cur });
    }
    return base;
  });
  const [operatingSystemsList, setOperatingSystemsList] = useState<OptionEntity[]>(() => {
    const base =
      operatingSystems.length > 0 ? [...operatingSystems] : [...DEFAULT_OPERATING_SYSTEMS];
    const cur = initialData?.computer?.os_name?.trim();
    if (cur && !base.some((o) => areStringsEquivalent(o.value, cur) || areStringsEquivalent(o.label, cur))) {
      base.push({ value: cur, label: cur });
    }
    return base;
  });

  const initialDeviceSpecs =
    initialData?.type === "NETWORK"
      ? initialData?.network_device
      : initialData?.type === "PRINTER"
        ? initialData?.printer
        : initialData?.computer;

  const initialRam = useMemo(
    () => memoryMbToGbDisplay(initialData?.computer?.memory_mb),
    [initialData?.computer?.memory_mb]
  );

  const [formData, setFormData] = useState({
    name: initialData?.name || "",
    type: initialData?.type || "COMPUTER",
    asset_tag: cloneSource ? "" : initialData?.asset_tag || "",
    manufacturer: initialData?.manufacturer || "",
    model: initialData?.model || "",
    serial_number: cloneSource ? "" : initialData?.serial_number || "",
    status: initialData?.status || "IN_USE",
    company_id: initialData?.company_id || companies[0]?.id || "",
    location_id: initialData?.location_id || "",
    department_id: initialData?.department_id || "",
    user_id: initialData?.user_id || "",
    responsible_name: initialData?.user_id ? "" : initialData?.responsible_name || "",
    responsible_type: initialData?.user_id
      ? "USER"
      : initialData?.responsible_name
        ? "MANUAL"
        : "",
    purchase_date: initialData?.purchase_date
      ? new Date(initialData.purchase_date).toISOString().split("T")[0]
      : "",
    warranty_end: initialData?.warranty_end
      ? new Date(initialData.warranty_end).toISOString().split("T")[0]
      : "",
    purchase_value: initialData?.purchase_value || "",
    notes: initialData?.notes || "",

    // Especificações Técnicas (Computador, Rede e Impressora)
    hostname: cloneSource ? "" : initialData?.computer?.hostname || "",
    ip_address: cloneSource ? "" : initialDeviceSpecs?.ip_address || "",
    mac_address: cloneSource ? "" : initialDeviceSpecs?.mac_address || "",
    os_name: initialData?.computer?.os_name || "",
    os_version: initialData?.computer?.os_version || "",
    processor: initialData?.computer?.processor || "",
    memory_gb: initialRam.gb,
    storage_gb: initialData?.computer?.storage_gb ? String(initialData.computer.storage_gb) : "",
    device_type: initialData?.computer?.device_type || "DESKTOP",
    domain_workgroup: initialData?.computer?.domain_workgroup || "WORKGROUP",
    physical_location: initialData?.computer?.physical_location || "",
    firmware: initialData?.network_device?.firmware || "",
    port_count: initialData?.network_device?.port_count || "",
    is_network:
      initialData?.printer?.is_network !== undefined
        ? Boolean(initialData.printer.is_network)
        : true,
  });

  const clearErrorForField = (field: string) => {
    if (errorField === field) {
      setErrorField(null);
      setSubmitError(null);
    }
  };

  // Opções memorizadas para os 6 campos inteligentes
  const responsibleOptions = useMemo<CreatableSelectOption[]>(() => {
    const userOpts: CreatableSelectOption[] = users.map((u) => ({
      value: `user:${u.id}`,
      label: u.name,
      sublabel: u.email || null,
      badge: "Usuário",
      badgeTone: "primary",
      meta: { kind: "USER", id: u.id },
    }));

    const manualOpts: CreatableSelectOption[] = manualRespList.map((m) => ({
      value: `manual:${m.name}`,
      label: m.name,
      sublabel: m.sublabel || "Responsável manual (sem acesso)",
      badge: "Manual",
      badgeTone: "warning",
      meta: { kind: "MANUAL", name: m.name },
    }));

    return [...userOpts, ...manualOpts];
  }, [users, manualRespList]);

  const responsibleValue = formData.user_id
    ? `user:${formData.user_id}`
    : formData.responsible_name
      ? `manual:${formData.responsible_name}`
      : "";

  const departmentOptions = useMemo<CreatableSelectOption[]>(() => {
    return departmentsList
      .filter(
        (d) =>
          !formData.company_id ||
          !d.company_id ||
          d.company_id === formData.company_id ||
          d.id === formData.department_id
      )
      .map((d) => ({
        value: d.id,
        label: d.name || "",
      }));
  }, [departmentsList, formData.company_id, formData.department_id]);

  const locationOptions = useMemo<CreatableSelectOption[]>(() => {
    return locationsList
      .filter(
        (l) =>
          !formData.company_id ||
          !l.company_id ||
          l.company_id === formData.company_id ||
          l.id === formData.location_id
      )
      .map((l) => ({
        value: l.id,
        label: l.name || "",
      }));
  }, [locationsList, formData.company_id, formData.location_id]);

  const companyOptions = useMemo<CreatableSelectOption[]>(() => {
    return companiesList.map((c) => ({
      value: c.id,
      label: c.name || c.trade_name || c.corporate_name || "",
      sublabel: c.cnpj ? `CNPJ ${formatCnpj(c.cnpj)}` : c.corporate_name || null,
    }));
  }, [companiesList]);

  const deviceTypeOptions = useMemo<CreatableSelectOption[]>(() => {
    return deviceTypesList.map((d) => ({
      value: d.value,
      label: d.label,
    }));
  }, [deviceTypesList]);

  const operatingSystemOptions = useMemo<CreatableSelectOption[]>(() => {
    return operatingSystemsList.map((o) => ({
      value: o.value,
      label: o.label,
    }));
  }, [operatingSystemsList]);

  const selectedCompanyLabel = useMemo(() => {
    const found = companiesList.find((c) => c.id === formData.company_id);
    return found?.name || found?.trade_name || found?.corporate_name || "";
  }, [companiesList, formData.company_id]);

  // Handlers de inclusão rápida sem perder os dados preenchidos
  const handleInlineCreateResponsible = async (text: string): Promise<CreatableSelectOption> => {
    const trimmed = text.trim();
    const res = await fetch("/api/requesters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: trimmed }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Não foi possível registrar o responsável manual.");
    }

    if (data.source === "USER") {
      setInlineFeedback(`Usuário "${data.name}" já existente no sistema foi selecionado.`);
      return {
        value: `user:${data.id}`,
        label: data.name,
        sublabel: data.email || null,
        badge: "Usuário",
        badgeTone: "primary",
        meta: { kind: "USER", id: data.id },
      };
    }

    setManualRespList((prev) => {
      if (prev.some((m) => areStringsEquivalent(m.name, data.name))) return prev;
      return [...prev, { name: data.name, sublabel: data.job_title || "Responsável manual" }];
    });
    setInlineFeedback(
      `Responsável manual "${data.name}" selecionado (sem criação de conta ou permissões).`
    );

    return {
      value: `manual:${data.name}`,
      label: data.name,
      sublabel: "Responsável manual (sem acesso)",
      badge: "Manual",
      badgeTone: "warning",
      meta: { kind: "MANUAL", name: data.name },
    };
  };

  const handleInlineCreateDepartment = async (text: string): Promise<CreatableSelectOption> => {
    if (!formData.company_id) {
      throw new Error("Selecione primeiro a Empresa Contábil para cadastrar um setor.");
    }
    const res = await fetch("/api/departments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: text.trim(),
        company_id: formData.company_id,
        location_id: formData.location_id || null,
        strict: true,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Não foi possível cadastrar o departamento/setor.");
    }
    setDepartmentsList((prev) => {
      if (prev.some((d) => d.id === data.id)) return prev;
      return [...prev, data];
    });
    setInlineFeedback(`Setor "${data.name}" cadastrado e selecionado com sucesso.`);
    return { value: data.id, label: data.name };
  };

  const handleInlineCreateAssetOption = async (
    category: "DEVICE_TYPE" | "OPERATING_SYSTEM",
    text: string
  ): Promise<CreatableSelectOption> => {
    const res = await fetch("/api/asset-options", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category,
        label: text.trim(),
        company_id: formData.company_id || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Não foi possível salvar a opção personalizada.");
    }

    const opt = { value: data.value, label: data.label };
    if (category === "DEVICE_TYPE") {
      setDeviceTypesList((prev) =>
        prev.some((d) => areStringsEquivalent(d.value, opt.value)) ? prev : [...prev, opt]
      );
      setInlineFeedback(`Tipo de dispositivo "${opt.label}" adicionado e selecionado.`);
    } else {
      setOperatingSystemsList((prev) =>
        prev.some((o) => areStringsEquivalent(o.value, opt.value)) ? prev : [...prev, opt]
      );
      setInlineFeedback(`Sistema operacional "${opt.label}" adicionado e selecionado.`);
    }
    return opt;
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

    if (!formData.company_id) {
      setErrorField("company_id");
      setSubmitError("Selecione a Empresa Contábil do equipamento.");
      return;
    }

    const techCheck = validateAssetTechnicalFields({
      ip_address: formData.ip_address,
      mac_address: formData.mac_address,
      storage_gb: formData.storage_gb,
      memory_gb: formData.memory_gb,
      purchase_date: formData.purchase_date,
      warranty_end: formData.warranty_end,
    });

    if (!techCheck.valid) {
      setErrorField(techCheck.field);
      setSubmitError(techCheck.error);
      return;
    }

    setLoading(true);

    try {
      const url = assetId ? `/api/assets/${assetId}` : "/api/assets";
      const method = assetId ? "PUT" : "POST";

      const { memory_gb, ...restForm } = formData;
      const payload = {
        ...restForm,
        memory_gb,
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
    <>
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

        {inlineFeedback && (
          <div className="p-3 rounded-xl bg-success/10 border border-success/30 text-success text-xs font-semibold flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{inlineFeedback}</span>
            </div>
            <button
              type="button"
              onClick={() => setInlineFeedback(null)}
              className="text-success/80 hover:text-success text-xs underline cursor-pointer"
            >
              Ocultar
            </button>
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
          <h3 className="text-lg font-semibold text-foreground mb-4 border-b border-border pb-2">
            Responsabilidade e Localização
          </h3>
          <div className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-2">
            <div>
              <CreatableSelect
                label="Usuário Responsável"
                placeholder="Não atribuído (pesquisar ou informar manual)"
                searchPlaceholder="Buscar usuário ou responsável..."
                options={responsibleOptions}
                value={responsibleValue}
                canCreate={canCreateCatalog}
                addButtonLabel="+ Adicionar novo"
                createPlaceholder="Nome completo do responsável manual..."
                createHelperText="Cria apenas identificação manual/externa, sem conta de login ou permissões."
                onInlineCreate={handleInlineCreateResponsible}
                error={errorField === "user_id"}
                onChange={(val) => {
                  clearErrorForField("user_id");
                  if (!val) {
                    setFormData({
                      ...formData,
                      user_id: "",
                      responsible_name: "",
                      responsible_type: "",
                    });
                  } else if (val.startsWith("user:")) {
                    setFormData({
                      ...formData,
                      user_id: val.slice(5),
                      responsible_name: "",
                      responsible_type: "USER",
                    });
                  } else if (val.startsWith("manual:")) {
                    setFormData({
                      ...formData,
                      user_id: "",
                      responsible_name: val.slice(7),
                      responsible_type: "MANUAL",
                    });
                  }
                }}
              />
              {formData.user_id && (
                <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-primary">
                  <UserCheck className="w-3.5 h-3.5" />
                  Usuário cadastrado vinculado ao sistema
                </p>
              )}
              {!formData.user_id && formData.responsible_name && (
                <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-warning">
                  <UserPen className="w-3.5 h-3.5" />
                  Responsável externo / manual (sem conta ou login)
                </p>
              )}
            </div>

            <div>
              <CreatableSelect
                label="Departamento / Setor"
                placeholder="Selecione ou pesquise o setor..."
                searchPlaceholder="Pesquisar setor..."
                options={departmentOptions}
                value={formData.department_id}
                canCreate={canCreateCatalog}
                addButtonLabel="+ Adicionar novo"
                createPlaceholder="Nome do novo setor..."
                createHelperText={
                  selectedCompanyLabel
                    ? `Será salvo na empresa ${selectedCompanyLabel}.`
                    : undefined
                }
                onInlineCreate={handleInlineCreateDepartment}
                error={errorField === "department_id"}
                onChange={(val) => {
                  clearErrorForField("department_id");
                  setFormData({ ...formData, department_id: val });
                }}
              />
            </div>

            <div>
              <CreatableSelect
                label="Localização Física"
                placeholder="Selecione ou pesquise a localização..."
                searchPlaceholder="Pesquisar sala, prédio ou unidade..."
                options={locationOptions}
                value={formData.location_id}
                canCreate={canCreateCatalog}
                addButtonLabel="+ Adicionar novo"
                onModalCreate={(seed) => {
                  setLocationModalSeed(seed);
                  setLocationModalOpen(true);
                }}
                error={errorField === "location_id"}
                onChange={(val) => {
                  clearErrorForField("location_id");
                  setFormData({ ...formData, location_id: val });
                }}
              />
            </div>

            <div>
              <CreatableSelect
                label="Empresa Contábil"
                required
                clearable={false}
                placeholder="Selecione a empresa..."
                searchPlaceholder="Pesquisar empresa ou CNPJ..."
                options={companyOptions}
                value={formData.company_id}
                canCreate={canCreateCompany}
                addButtonLabel="+ Adicionar novo"
                onModalCreate={(seed) => {
                  setCompanyModalSeed(seed);
                  setCompanyModalOpen(true);
                }}
                error={errorField === "company_id"}
                onChange={(val) => {
                  clearErrorForField("company_id");
                  setFormData((prev) => {
                    const deptValid =
                      !prev.department_id ||
                      departmentsList.some(
                        (d) =>
                          d.id === prev.department_id &&
                          (!d.company_id || d.company_id === val)
                      );
                    const locValid =
                      !prev.location_id ||
                      locationsList.some(
                        (l) =>
                          l.id === prev.location_id &&
                          (!l.company_id || l.company_id === val)
                      );
                    return {
                      ...prev,
                      company_id: val,
                      department_id: deptValid ? prev.department_id : "",
                      location_id: locValid ? prev.location_id : "",
                    };
                  });
                }}
              />
            </div>
          </div>
        </div>

        {/* Especificações Técnicas (Computador/Notebook/Servidor) */}
        {formData.type === "COMPUTER" && (
          <div>
            <h3 className="text-lg font-semibold text-foreground mb-4 border-b border-border pb-2">
              Informações Técnicas
            </h3>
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
                <CreatableSelect
                  label="Tipo de Dispositivo"
                  clearable={false}
                  placeholder="Selecione o tipo..."
                  searchPlaceholder="Pesquisar tipo..."
                  options={deviceTypeOptions}
                  value={formData.device_type}
                  canCreate={canCreateCatalog}
                  addButtonLabel="+ Adicionar novo"
                  createPlaceholder="Ex: Terminal PDV, Mac Mini..."
                  createHelperText="Ficará disponível para reutilização nos próximos cadastros."
                  onInlineCreate={(text) =>
                    handleInlineCreateAssetOption("DEVICE_TYPE", text)
                  }
                  onChange={(val) =>
                    setFormData({ ...formData, device_type: val || "DESKTOP" })
                  }
                />
              </div>

              <div>
                <CreatableSelect
                  label="Sistema Operacional"
                  placeholder="Selecione ou adicione o SO..."
                  searchPlaceholder="Pesquisar Windows, Linux, macOS..."
                  options={operatingSystemOptions}
                  value={formData.os_name}
                  canCreate={canCreateCatalog}
                  addButtonLabel="+ Adicionar novo"
                  createPlaceholder="Ex: Windows 11 IoT, Rocky Linux 9..."
                  createHelperText="Será salvo na lista para uso futuro."
                  onInlineCreate={(text) =>
                    handleInlineCreateAssetOption("OPERATING_SYSTEM", text)
                  }
                  onChange={(val) => setFormData({ ...formData, os_name: val })}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground">Versão do SO</label>
                <input
                  type="text"
                  value={formData.os_version}
                  onChange={(e) => setFormData({ ...formData, os_version: e.target.value })}
                  className="mt-1.5 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm"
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
                <label className="block text-sm font-medium text-foreground">Memória RAM (GB)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="4096"
                  value={formData.memory_gb}
                  onChange={(e) => {
                    clearErrorForField("memory_gb");
                    setFormData({ ...formData, memory_gb: e.target.value });
                  }}
                  className={`mt-2 block w-full rounded-md border bg-background px-3 py-2 text-foreground sm:text-sm ${inputBorder("memory_gb")}`}
                  placeholder="Ex: 8, 16, 32"
                />
                {initialRam.isLegacyUnit && (
                  <p className="mt-1 text-[11px] text-warning flex items-center gap-1">
                    <Info className="w-3 h-3 shrink-0" />
                    <span>Valor legado detectado ({initialRam.gb} GB) — ao salvar será padronizado internamente.</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground">Armazenamento (GB)</label>
                <input
                  type="number"
                  min="1"
                  max="1048576"
                  value={formData.storage_gb}
                  onChange={(e) => {
                    clearErrorForField("storage_gb");
                    setFormData({ ...formData, storage_gb: e.target.value });
                  }}
                  className={`mt-2 block w-full rounded-md border bg-background px-3 py-2 text-foreground sm:text-sm ${inputBorder("storage_gb")}`}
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
                onChange={(e) => {
                  clearErrorForField("warranty_end");
                  setFormData({ ...formData, purchase_date: e.target.value });
                }}
                className="mt-2 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus:ring-primary focus:border-primary sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground">Fim da Garantia</label>
              <input
                type="date"
                value={formData.warranty_end}
                onChange={(e) => {
                  clearErrorForField("warranty_end");
                  setFormData({ ...formData, warranty_end: e.target.value });
                }}
                className={`mt-2 block w-full rounded-md border bg-background px-3 py-2 text-foreground sm:text-sm ${inputBorder("warranty_end")}`}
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

      <LocationQuickModal
        isOpen={locationModalOpen}
        initialName={locationModalSeed}
        companyId={formData.company_id}
        companyLabel={selectedCompanyLabel}
        onClose={() => setLocationModalOpen(false)}
        onCreated={(newLoc) => {
          setLocationsList((prev) =>
            prev.some((l) => l.id === newLoc.id) ? prev : [...prev, newLoc]
          );
          setFormData((prev) => ({ ...prev, location_id: newLoc.id }));
          clearErrorForField("location_id");
          setInlineFeedback(`Localização "${newLoc.name}" cadastrada e selecionada.`);
        }}
      />

      <CompanyQuickModal
        isOpen={companyModalOpen}
        initialName={companyModalSeed}
        onClose={() => setCompanyModalOpen(false)}
        onCreated={(newComp) => {
          const formatted = {
            id: newComp.id,
            name: newComp.trade_name || newComp.corporate_name,
            corporate_name: newComp.corporate_name,
            trade_name: newComp.trade_name,
            cnpj: newComp.cnpj,
          };
          setCompaniesList((prev) =>
            prev.some((c) => c.id === formatted.id) ? prev : [...prev, formatted]
          );
          setFormData((prev) => ({
            ...prev,
            company_id: formatted.id,
            department_id: "",
            location_id: "",
          }));
          clearErrorForField("company_id");
          setInlineFeedback(`Empresa "${formatted.name}" cadastrada e selecionada.`);
        }}
      />
    </>
  );
}
