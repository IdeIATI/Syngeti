"use client";

import { useState, useRef, useEffect, useId, useMemo } from "react";
import { Check, ChevronDown, Plus, Search, Loader2, AlertCircle, X } from "lucide-react";
import { normalizeString, areStringsEquivalent } from "@/lib/normalize";

export interface CreatableSelectOption {
  value: string;
  label: string;
  sublabel?: string | null;
  badge?: string | null;
  badgeTone?: "primary" | "warning" | "neutral";
  meta?: any;
}

export interface CreatableSelectProps {
  label?: string;
  required?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  options: CreatableSelectOption[];
  value: string;
  onChange: (value: string, option: CreatableSelectOption | null) => void;
  clearable?: boolean;
  disabled?: boolean;
  error?: boolean;
  hint?: string;
  canCreate?: boolean;
  addButtonLabel?: string;
  createHelperText?: string;
  createPlaceholder?: string;
  onInlineCreate?: (text: string) => Promise<CreatableSelectOption>;
  onModalCreate?: (initialText: string) => void;
  className?: string;
  icon?: React.ReactNode;
}

const BADGE_CLASSES: Record<"primary" | "warning" | "neutral", string> = {
  primary: "bg-primary/10 text-primary border-primary/25",
  warning: "bg-warning/15 text-warning border-warning/30",
  neutral: "bg-surface-elevated text-muted-foreground border-border",
};

export default function CreatableSelect({
  label,
  required = false,
  placeholder = "Selecione ou pesquise...",
  searchPlaceholder = "Pesquisar opção...",
  emptyMessage = "Nenhuma opção encontrada",
  options,
  value,
  onChange,
  clearable = true,
  disabled = false,
  error = false,
  hint,
  canCreate = false,
  addButtonLabel = "+ Adicionar novo",
  createHelperText,
  createPlaceholder = "Digite o novo valor...",
  onInlineCreate,
  onModalCreate,
  className = "",
  icon,
}: CreatableSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);

  // Modo de inclusão inline dentro do dropdown
  const [inlineMode, setInlineMode] = useState(false);
  const [inlineInput, setInlineInput] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const inlineInputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const triggerId = useId();

  const selectedOption = useMemo(() => {
    if (!value) return null;
    return options.find((opt) => opt.value === value) || { value, label: value };
  }, [options, value]);

  const filteredOptions = useMemo(() => {
    const raw = searchTerm.trim();
    if (!raw) return options;
    const term = normalizeString(raw);
    return options.filter(
      (opt) =>
        normalizeString(opt.label).includes(term) ||
        (opt.sublabel && normalizeString(opt.sublabel).includes(term)) ||
        (opt.badge && normalizeString(opt.badge).includes(term))
    );
  }, [options, searchTerm]);

  const MAX_VISIBLE = 60;
  const visibleOptions = filteredOptions.slice(0, MAX_VISIBLE);
  const remainingCount = filteredOptions.length - visibleOptions.length;

  const exactMatch = useMemo(() => {
    const raw = searchTerm.trim();
    if (!raw) return undefined;
    return options.find(
      (opt) => areStringsEquivalent(opt.label, raw) || areStringsEquivalent(opt.value, raw)
    );
  }, [options, searchTerm]);

  const showContextualCreate =
    canCreate &&
    (!!onInlineCreate || !!onModalCreate) &&
    searchTerm.trim().length > 0 &&
    !exactMatch &&
    !inlineMode;

  const closeDropdown = () => {
    setIsOpen(false);
    setSearchTerm("");
    setInlineMode(false);
    setInlineInput("");
    setCreateError(null);
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        closeDropdown();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setHighlightedIndex(0);
      setTimeout(() => {
        if (inlineMode) {
          inlineInputRef.current?.focus();
        } else {
          searchInputRef.current?.focus();
        }
      }, 30);
    }
  }, [isOpen, inlineMode]);

  const handleSelectOption = (option: CreatableSelectOption) => {
    onChange(option.value, option);
    closeDropdown();
  };

  const executeInlineCreate = async (rawValue: string) => {
    const trimmed = rawValue.trim();
    if (!trimmed) {
      setCreateError("Informe um valor válido antes de confirmar.");
      return;
    }

    const existing = options.find(
      (opt) => areStringsEquivalent(opt.label, trimmed) || areStringsEquivalent(opt.value, trimmed)
    );
    if (existing) {
      handleSelectOption(existing);
      return;
    }

    if (!onInlineCreate) return;

    setIsCreating(true);
    setCreateError(null);

    try {
      const created = await onInlineCreate(trimmed);
      if (!created || !created.value) {
        throw new Error("O novo cadastro não retornou um identificador válido.");
      }
      onChange(created.value, created);
      closeDropdown();
    } catch (err: any) {
      setCreateError(err?.message || "Não foi possível salvar o novo registro.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleTriggerAddNew = (seedText?: string) => {
    const initial = (seedText ?? searchTerm).trim();
    if (onModalCreate) {
      closeDropdown();
      onModalCreate(initial);
      return;
    }
    if (onInlineCreate) {
      setCreateError(null);
      setInlineInput(initial);
      setInlineMode(true);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;

    if (!isOpen) {
      if (e.key === "Enter" || e.key === "ArrowDown" || e.key === " ") {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    if (inlineMode) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setInlineMode(false);
        setCreateError(null);
      }
      return;
    }

    const itemCount = visibleOptions.length + (showContextualCreate ? 1 : 0);

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (itemCount > 0) setHighlightedIndex((prev) => (prev + 1) % itemCount);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (itemCount > 0) setHighlightedIndex((prev) => (prev - 1 + itemCount) % itemCount);
    } else if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      if (highlightedIndex >= 0 && highlightedIndex < visibleOptions.length) {
        handleSelectOption(visibleOptions[highlightedIndex]);
      } else if (showContextualCreate) {
        if (onModalCreate) {
          handleTriggerAddNew(searchTerm.trim());
        } else {
          executeInlineCreate(searchTerm.trim());
        }
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeDropdown();
    }
  };

  const triggerBorder = error
    ? "border-danger ring-1 ring-danger"
    : isOpen
      ? "border-primary ring-2 ring-primary/20"
      : "border-border hover:border-primary/50";

  return (
    <div className={`relative flex flex-col gap-1.5 ${className}`} ref={containerRef}>
      {label && (
        <label
          htmlFor={triggerId}
          className="block text-sm font-medium text-foreground flex items-center gap-1.5"
        >
          {icon}
          <span>{label}</span>
          {required && <span className="text-danger">*</span>}
        </label>
      )}

      <button
        id={triggerId}
        type="button"
        disabled={disabled}
        onClick={() => (isOpen ? closeDropdown() : setIsOpen(true))}
        onKeyDown={handleKeyDown}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        className={`w-full flex items-center justify-between text-left px-3 py-2 rounded-md border transition-colors text-sm ${
          disabled
            ? "bg-muted/40 border-border text-muted-foreground cursor-not-allowed"
            : `bg-background text-foreground ${triggerBorder} cursor-pointer`
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1 pr-2">
          {selectedOption ? (
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-medium text-foreground truncate">{selectedOption.label}</span>
              {selectedOption.badge && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold shrink-0 ${
                    BADGE_CLASSES[selectedOption.badgeTone || "neutral"]
                  }`}
                >
                  {selectedOption.badge}
                </span>
              )}
              {selectedOption.sublabel && (
                <span className="text-xs text-muted-foreground truncate hidden sm:inline">
                  • {selectedOption.sublabel}
                </span>
              )}
            </div>
          ) : (
            <span className="text-muted-foreground truncate">{placeholder}</span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0 text-muted-foreground">
          {clearable && value && !disabled && (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onChange("", null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange("", null);
                }
              }}
              className="p-0.5 hover:text-foreground hover:bg-surface-elevated rounded transition-colors"
              title="Limpar seleção"
              aria-label="Limpar seleção"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-150 ${
              isOpen ? "rotate-180 text-primary" : ""
            }`}
          />
        </div>
      </button>

      {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}

      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute z-50 top-full left-0 right-0 mt-1 bg-surface border border-border rounded-xl shadow-xl overflow-hidden flex flex-col max-h-80 animate-in fade-in zoom-in-95 duration-100"
        >
          {/* Barra de pesquisa */}
          <div className="p-2 border-b border-border bg-surface-elevated/50">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 absolute left-2.5 text-muted-foreground pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setHighlightedIndex(0);
                  setCreateError(null);
                }}
                onKeyDown={handleKeyDown}
                placeholder={searchPlaceholder}
                className="w-full text-xs bg-background border border-border rounded-lg pl-8 pr-3 py-1.5 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
              />
            </div>
          </div>

          {/* Caixa inline de cadastro */}
          {inlineMode && (
            <div className="p-2.5 border-b border-border bg-primary-soft/30 space-y-2">
              <div className="text-[11px] font-semibold text-foreground flex items-center justify-between">
                <span>Adicionar novo registro</span>
                <button
                  type="button"
                  onClick={() => {
                    setInlineMode(false);
                    setCreateError(null);
                  }}
                  className="text-muted-foreground hover:text-foreground text-[11px] cursor-pointer"
                >
                  Voltar
                </button>
              </div>
              <input
                ref={inlineInputRef}
                type="text"
                value={inlineInput}
                onChange={(e) => {
                  setInlineInput(e.target.value);
                  setCreateError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    e.stopPropagation();
                    executeInlineCreate(inlineInput);
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    setInlineMode(false);
                    setCreateError(null);
                  }
                }}
                disabled={isCreating}
                placeholder={createPlaceholder}
                className="w-full text-xs bg-background border border-border rounded-lg px-2.5 py-1.5 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
              />
              {createHelperText && (
                <p className="text-[10px] text-muted-foreground leading-tight">
                  {createHelperText}
                </p>
              )}
              {createError && (
                <div className="p-2 rounded-lg bg-danger/10 border border-danger/30 text-danger text-[11px] font-medium flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isCreating}
                  onClick={() => {
                    setInlineMode(false);
                    setCreateError(null);
                  }}
                  className="px-2.5 py-1 rounded-md border border-border text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-surface-elevated cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isCreating}
                  onClick={() => executeInlineCreate(inlineInput)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-primary text-primary-foreground text-[11px] font-semibold hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
                >
                  {isCreating ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    <>
                      <Check className="w-3 h-3" />
                      Salvar e selecionar
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Lista de opções */}
          <div className="overflow-y-auto flex-1 p-1.5 space-y-0.5">
            {showContextualCreate && (
              <button
                type="button"
                disabled={isCreating}
                onClick={() =>
                  onModalCreate
                    ? handleTriggerAddNew(searchTerm.trim())
                    : executeInlineCreate(searchTerm.trim())
                }
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-xs font-semibold transition-colors cursor-pointer ${
                  highlightedIndex === visibleOptions.length || visibleOptions.length === 0
                    ? "bg-primary text-primary-foreground"
                    : "bg-primary/10 text-primary hover:bg-primary/20"
                }`}
              >
                {isCreating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="truncate">
                  {isCreating ? "Salvando..." : `Adicionar "${searchTerm.trim()}"`}
                </span>
              </button>
            )}

            {createError && !inlineMode && (
              <div className="p-2 mx-1 my-1 rounded-lg bg-danger/10 border border-danger/30 text-danger text-[11px] font-medium flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            {visibleOptions.length > 0 ? (
              <>
                {visibleOptions.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightedIndex;
                  return (
                    <button
                      key={`${opt.value}-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleSelectOption(opt)}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-primary/15 text-primary font-semibold"
                          : isHighlighted
                            ? "bg-surface-elevated text-foreground"
                            : "text-foreground hover:bg-surface-elevated/70"
                      }`}
                    >
                      <div className="flex flex-col min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate">{opt.label}</span>
                          {opt.badge && (
                            <span
                              className={`text-[9px] px-1.5 py-0.2 rounded border font-semibold shrink-0 ${
                                BADGE_CLASSES[opt.badgeTone || "neutral"]
                              }`}
                            >
                              {opt.badge}
                            </span>
                          )}
                        </div>
                        {opt.sublabel && (
                          <span className="text-[10px] text-muted-foreground truncate">
                            {opt.sublabel}
                          </span>
                        )}
                      </div>
                      {isSelected && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                    </button>
                  );
                })}
                {remainingCount > 0 && (
                  <div className="px-2.5 py-1.5 text-center text-[10px] text-muted-foreground">
                    +{remainingCount} opções. Digite para filtrar.
                  </div>
                )}
              </>
            ) : !showContextualCreate ? (
              <div className="p-3 text-center text-xs text-muted-foreground">
                {emptyMessage}
              </div>
            ) : null}
          </div>

          {/* Rodapé fixo + Adicionar novo */}
          {canCreate && (onInlineCreate || onModalCreate) && !inlineMode && (
            <div className="p-1.5 border-t border-border bg-surface-elevated/40">
              <button
                type="button"
                onClick={() => handleTriggerAddNew()}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-primary hover:bg-primary/10 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{addButtonLabel.replace(/^\+\s*/, "")}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
