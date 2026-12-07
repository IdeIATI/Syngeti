"use client";

import { useState, useEffect } from "react";
import { X, MapPin, Building2, AlertCircle, Loader2, Check } from "lucide-react";
import { formatCnpj, isValidCnpj } from "@/lib/cnpj";

export function LocationQuickModal({
  isOpen,
  initialName = "",
  companyId,
  companyLabel,
  onClose,
  onCreated,
}: {
  isOpen: boolean;
  initialName?: string;
  companyId: string;
  companyLabel: string;
  onClose: () => void;
  onCreated: (location: { id: string; name: string; company_id: string }) => void;
}) {
  const [name, setName] = useState(initialName);
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName(initialName);
      setAddress("");
      setError(null);
    }
  }, [isOpen, initialName]);

  if (!isOpen) return null;

  const handleSave = async () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError("Informe o nome da localização física (mínimo 2 caracteres).");
      return;
    }
    if (!companyId) {
      setError("Selecione primeiro a Empresa Contábil no formulário.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          address: address.trim() || null,
          company_id: companyId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Não foi possível cadastrar a localização física.");
        setSaving(false);
        return;
      }
      onCreated(data);
      onClose();
    } catch (err: any) {
      setError(err?.message || "Erro ao cadastrar localização física.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-location-title"
        className="w-full max-w-md bg-surface border border-border rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-surface-elevated/40">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary/15 text-primary flex items-center justify-center">
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <h3 id="quick-location-title" className="text-sm font-bold text-foreground">
                Nova Localização Física
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Empresa vinculada: <span className="font-semibold text-foreground">{companyLabel || "Não selecionada"}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-elevated cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs font-semibold flex items-center gap-2" role="alert">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1.5">
              Nome da Localização / Sala / Prédio *
            </label>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => {
                setError(null);
                setName(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.stopPropagation();
                  handleSave();
                }
              }}
              placeholder="Ex: Matriz - 2º Andar - Sala TI"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1.5">
              Endereço ou Referência (opcional)
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Ex: Av. Brasil, 1200 - Bloco B"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
            />
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-border bg-surface-elevated/30 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-border text-xs font-semibold text-foreground hover:bg-surface-elevated cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            {saving ? "Salvando..." : "Salvar localização"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function CompanyQuickModal({
  isOpen,
  initialName = "",
  onClose,
  onCreated,
}: {
  isOpen: boolean;
  initialName?: string;
  onClose: () => void;
  onCreated: (company: {
    id: string;
    corporate_name: string;
    trade_name: string;
    cnpj?: string | null;
  }) => void;
}) {
  const [corporateName, setCorporateName] = useState(initialName);
  const [tradeName, setTradeName] = useState(initialName);
  const [cnpj, setCnpj] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCorporateName(initialName);
      setTradeName(initialName);
      setCnpj("");
      setEmail("");
      setError(null);
      setErrorField(null);
    }
  }, [isOpen, initialName]);

  if (!isOpen) return null;

  const handleSave = async () => {
    setError(null);
    setErrorField(null);

    if (corporateName.trim().length < 3) {
      setErrorField("corporate_name");
      setError("A Razão Social deve ter pelo menos 3 caracteres.");
      return;
    }

    if (tradeName.trim().length < 2) {
      setErrorField("trade_name");
      setError("O Nome Fantasia deve ter pelo menos 2 caracteres.");
      return;
    }

    if (!isValidCnpj(cnpj)) {
      setErrorField("cnpj");
      setError("CNPJ inválido. Informe um CNPJ real com 14 dígitos e dígitos verificadores válidos.");
      return;
    }

    setSaving(true);

    try {
      const res = await fetch("/api/companies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          corporate_name: corporateName.trim(),
          trade_name: tradeName.trim(),
          cnpj: cnpj.trim(),
          email: email.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.field) setErrorField(data.field);
        setError(data.error || "Não foi possível cadastrar a empresa.");
        setSaving(false);
        return;
      }
      onCreated(data);
      onClose();
    } catch (err: any) {
      setError(err?.message || "Erro ao cadastrar empresa.");
    } finally {
      setSaving(false);
    }
  };

  const fieldRing = (field: string) =>
    errorField === field
      ? "border-danger ring-1 ring-danger"
      : "border-border focus:ring-2 focus:ring-primary/40 focus:border-primary";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-company-title"
        className="w-full max-w-md bg-surface border border-border rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-surface-elevated/40">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary/15 text-primary flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h3 id="quick-company-title" className="text-sm font-bold text-foreground">
                Nova Empresa Contábil
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Cadastro validado com CNPJ único e trilha de auditoria.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-elevated cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          {error && (
            <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs font-semibold flex items-center gap-2" role="alert">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Razão Social *
            </label>
            <input
              type="text"
              autoFocus
              value={corporateName}
              onChange={(e) => {
                if (errorField === "corporate_name") {
                  setErrorField(null);
                  setError(null);
                }
                setCorporateName(e.target.value);
              }}
              placeholder="Ex: D'Lamb Indústria e Comércio Ltda"
              className={`w-full rounded-lg border bg-background px-3 py-2 text-sm text-foreground focus:outline-none ${fieldRing("corporate_name")}`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Nome Fantasia *
            </label>
            <input
              type="text"
              value={tradeName}
              onChange={(e) => {
                if (errorField === "trade_name") {
                  setErrorField(null);
                  setError(null);
                }
                setTradeName(e.target.value);
              }}
              placeholder="Ex: D'Lamb Matriz"
              className={`w-full rounded-lg border bg-background px-3 py-2 text-sm text-foreground focus:outline-none ${fieldRing("trade_name")}`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              CNPJ *
            </label>
            <input
              type="text"
              value={cnpj}
              onChange={(e) => {
                if (errorField === "cnpj") {
                  setErrorField(null);
                  setError(null);
                }
                setCnpj(formatCnpj(e.target.value));
              }}
              placeholder="00.000.000/0001-00"
              maxLength={18}
              className={`w-full rounded-lg border bg-background px-3 py-2 text-sm font-mono text-foreground focus:outline-none ${fieldRing("cnpj")}`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              E-mail Corporativo (opcional)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => {
                if (errorField === "email") {
                  setErrorField(null);
                  setError(null);
                }
                setEmail(e.target.value);
              }}
              placeholder="ti@empresa.com.br"
              className={`w-full rounded-lg border bg-background px-3 py-2 text-sm text-foreground focus:outline-none ${fieldRing("email")}`}
            />
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-border bg-surface-elevated/30 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-border text-xs font-semibold text-foreground hover:bg-surface-elevated cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            {saving ? "Validando..." : "Salvar empresa"}
          </button>
        </div>
      </div>
    </div>
  );
}
