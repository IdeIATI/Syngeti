import { memoryGbToMb } from "@/lib/assetMemory";

export function normalizeMacAddress(mac?: string | null): string {
  if (!mac) return "";
  return mac.trim().replace(/[:-]/g, "").toUpperCase();
}

export interface AssetTechnicalValidationInput {
  ip_address?: string | null;
  mac_address?: string | null;
  storage_gb?: string | number | null;
  memory_gb?: string | number | null;
  purchase_date?: string | null;
  warranty_end?: string | null;
}

export type AssetTechnicalValidationResult =
  | { valid: true }
  | {
      valid: false;
      field: "ip_address" | "mac_address" | "storage_gb" | "memory_gb" | "warranty_end";
      error: string;
    };

const IPV4_REGEX =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const IPV6_REGEX = /^([0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}$/;
const MAC_CLEAN_REGEX = /^[0-9A-F]{12}$/;

/**
 * Valida formato e consistência técnica de campos de hardware e ciclo de vida (client e server safe).
 */
export function validateAssetTechnicalFields(
  input: AssetTechnicalValidationInput
): AssetTechnicalValidationResult {
  const ip = input.ip_address?.trim() || "";
  if (ip && !IPV4_REGEX.test(ip) && !IPV6_REGEX.test(ip)) {
    return {
      valid: false,
      field: "ip_address",
      error: "Endereço IP inválido. Utilize o formato IPv4 (ex: 192.168.1.50) ou IPv6 válido.",
    };
  }

  const macRaw = input.mac_address?.trim() || "";
  if (macRaw) {
    const cleanMac = normalizeMacAddress(macRaw);
    if (!MAC_CLEAN_REGEX.test(cleanMac)) {
      return {
        valid: false,
        field: "mac_address",
        error: "Endereço MAC inválido. Informe 12 dígitos hexadecimais (ex: 00:1A:2B:3C:4D:5E).",
      };
    }
  }

  if (
    input.memory_gb !== undefined &&
    input.memory_gb !== null &&
    String(input.memory_gb).trim() !== ""
  ) {
    const ramCheck = memoryGbToMb(input.memory_gb);
    if (!ramCheck.valid) {
      return {
        valid: false,
        field: "memory_gb",
        error: ramCheck.error || "Memória RAM inválida.",
      };
    }
  }

  if (
    input.storage_gb !== undefined &&
    input.storage_gb !== null &&
    String(input.storage_gb).trim() !== ""
  ) {
    const storageNum = Number(String(input.storage_gb).trim());
    if (!Number.isInteger(storageNum) || storageNum <= 0 || storageNum > 1048576) {
      return {
        valid: false,
        field: "storage_gb",
        error: "Armazenamento deve ser um número inteiro positivo em GB (ex: 256, 512, 1024).",
      };
    }
  }

  if (input.purchase_date && input.warranty_end) {
    const purchase = new Date(input.purchase_date);
    const warranty = new Date(input.warranty_end);
    if (!Number.isNaN(purchase.getTime()) && !Number.isNaN(warranty.getTime()) && warranty < purchase) {
      return {
        valid: false,
        field: "warranty_end",
        error: "A data de fim da garantia não pode ser anterior à data de aquisição.",
      };
    }
  }

  return { valid: true };
}
