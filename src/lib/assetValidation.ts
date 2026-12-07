import { prisma } from "@/lib/prisma";
import {
  normalizeMacAddress,
  validateAssetTechnicalFields,
  type AssetTechnicalValidationInput,
  type AssetTechnicalValidationResult,
} from "@/lib/assetTechnicalValidation";

export {
  normalizeMacAddress,
  validateAssetTechnicalFields,
  type AssetTechnicalValidationInput,
  type AssetTechnicalValidationResult,
};

export interface AssetIdentifierInput {
  asset_tag?: string | null;
  serial_number?: string | null;
  hostname?: string | null;
  ip_address?: string | null;
  mac_address?: string | null;
  excludeAssetId?: string;
}

export type AssetIdentifierValidationResult =
  | { valid: true }
  | {
      valid: false;
      field: "asset_tag" | "serial_number" | "hostname" | "ip_address" | "mac_address";
      error: string;
    };

/**
 * Valida unicidade de identificadores físicos e lógicos de equipamentos
 * (Patrimônio, Número de Série, Hostname, Endereço IP e Endereço MAC)
 * em todos os modelos de dispositivos do CMDB.
 */
export async function validateUniqueAssetIdentifiers(
  input: AssetIdentifierInput
): Promise<AssetIdentifierValidationResult> {
  const tag = input.asset_tag?.trim() || "";
  const serial = input.serial_number?.trim() || "";
  const host = input.hostname?.trim() || "";
  const ip = input.ip_address?.trim() || "";
  const normalizedMac = normalizeMacAddress(input.mac_address);
  const excludeId = input.excludeAssetId;

  const assetWhereNot = excludeId ? { id: { not: excludeId } } : undefined;
  const subDeviceWhereNot = excludeId ? { asset_id: { not: excludeId } } : undefined;

  const [
    dupTag,
    dupSerial,
    dupHost,
    dupCompIp,
    dupNetIp,
    dupPrintIp,
    compMacs,
    netMacs,
    printMacs,
  ] = await Promise.all([
    tag
      ? prisma.asset.findFirst({
          where: { ...assetWhereNot, asset_tag: { equals: tag, mode: "insensitive" } },
          select: { id: true, name: true, internal_id: true, asset_tag: true },
        })
      : Promise.resolve(null),
    serial
      ? prisma.asset.findFirst({
          where: { ...assetWhereNot, serial_number: { equals: serial, mode: "insensitive" } },
          select: { id: true, name: true, internal_id: true },
        })
      : Promise.resolve(null),
    host
      ? prisma.computer.findFirst({
          where: { ...subDeviceWhereNot, hostname: { equals: host, mode: "insensitive" } },
          select: { asset_id: true, hostname: true },
        })
      : Promise.resolve(null),
    ip
      ? prisma.computer.findFirst({
          where: { ...subDeviceWhereNot, ip_address: { equals: ip, mode: "insensitive" } },
          select: { asset_id: true, ip_address: true },
        })
      : Promise.resolve(null),
    ip
      ? prisma.networkDevice.findFirst({
          where: { ...subDeviceWhereNot, ip_address: { equals: ip, mode: "insensitive" } },
          select: { asset_id: true, ip_address: true },
        })
      : Promise.resolve(null),
    ip
      ? prisma.printer.findFirst({
          where: { ...subDeviceWhereNot, ip_address: { equals: ip, mode: "insensitive" } },
          select: { asset_id: true, ip_address: true },
        })
      : Promise.resolve(null),
    normalizedMac
      ? prisma.computer.findMany({
          where: { ...subDeviceWhereNot, mac_address: { not: null } },
          select: { asset_id: true, mac_address: true },
        })
      : Promise.resolve([]),
    normalizedMac
      ? prisma.networkDevice.findMany({
          where: { ...subDeviceWhereNot, mac_address: { not: null } },
          select: { asset_id: true, mac_address: true },
        })
      : Promise.resolve([]),
    normalizedMac
      ? prisma.printer.findMany({
          where: { ...subDeviceWhereNot, mac_address: { not: null } },
          select: { asset_id: true, mac_address: true },
        })
      : Promise.resolve([]),
  ]);

  if (dupTag) {
    return {
      valid: false,
      field: "asset_tag",
      error: `O patrimônio "${tag}" já está cadastrado em "${dupTag.name}" (${dupTag.internal_id}).`,
    };
  }

  if (dupSerial) {
    return {
      valid: false,
      field: "serial_number",
      error: `O número de série "${serial}" já está cadastrado em "${dupSerial.name}" (${dupSerial.internal_id}).`,
    };
  }

  if (dupHost) {
    return {
      valid: false,
      field: "hostname",
      error: `O hostname "${host}" já está em uso por outro equipamento.`,
    };
  }

  if (dupCompIp || dupNetIp || dupPrintIp) {
    return {
      valid: false,
      field: "ip_address",
      error: `O endereço IP "${ip}" já está atribuído a outro equipamento.`,
    };
  }

  if (normalizedMac) {
    const allMacs = [...compMacs, ...netMacs, ...printMacs];
    const macConflict = allMacs.find((m) => normalizeMacAddress(m.mac_address) === normalizedMac);
    if (macConflict) {
      return {
        valid: false,
        field: "mac_address",
        error: `O endereço MAC "${input.mac_address?.trim()}" já está cadastrado em outro equipamento.`,
      };
    }
  }

  return { valid: true };
}
