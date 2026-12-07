/**
 * Conversão segura de memória RAM entre MB (banco de dados `memory_mb`) e GB (interface).
 * Trata valores legados gravados incorretamente em GB (< 512) sem corromper o histórico.
 */

export function memoryMbToGbDisplay(
  memoryMb?: number | null
): { gb: string; isLegacyUnit: boolean } {
  if (memoryMb === null || memoryMb === undefined || !Number.isFinite(Number(memoryMb))) {
    return { gb: "", isLegacyUnit: false };
  }

  const num = Number(memoryMb);
  if (num <= 0) {
    return { gb: "", isLegacyUnit: false };
  }

  // Valores menores que 512 MB na prática representam entradas legadas digitadas diretamente em GB (ex: 8, 16, 32)
  if (num < 512) {
    return { gb: String(num), isLegacyUnit: true };
  }

  const gbValue = num / 1024;
  const formatted = Number.isInteger(gbValue)
    ? String(gbValue)
    : Number(gbValue.toFixed(2)).toString();

  return { gb: formatted, isLegacyUnit: false };
}

export function memoryGbToMb(gbInput?: string | number | null): {
  valid: boolean;
  memoryMb: number | null;
  error?: string;
} {
  if (gbInput === null || gbInput === undefined) {
    return { valid: true, memoryMb: null };
  }

  const raw = String(gbInput).trim();
  if (raw === "") {
    return { valid: true, memoryMb: null };
  }

  const normalized = raw.replace(",", ".");
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return {
      valid: false,
      memoryMb: null,
      error: "Informe um valor de memória RAM em GB maior que zero (ex: 8, 16, 32).",
    };
  }

  if (parsed > 4096) {
    return {
      valid: false,
      memoryMb: null,
      error: "A memória RAM em GB deve ser no máximo 4096 GB (4 TB).",
    };
  }

  return {
    valid: true,
    memoryMb: Math.round(parsed * 1024),
  };
}

export function formatMemoryFromMb(memoryMb?: number | null): string {
  const { gb } = memoryMbToGbDisplay(memoryMb);
  return gb ? `${gb} GB` : "N/A";
}
