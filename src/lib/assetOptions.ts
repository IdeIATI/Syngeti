import { prisma } from "@/lib/prisma";
import { areStringsEquivalent } from "@/lib/normalize";
import {
  DEFAULT_DEVICE_TYPES,
  DEFAULT_OPERATING_SYSTEMS,
  type AssetFieldOptionItem,
} from "@/lib/assetOptionDefaults";

export { DEFAULT_DEVICE_TYPES, DEFAULT_OPERATING_SYSTEMS, type AssetFieldOptionItem };

function mergeDistinctOptions(
  defaults: AssetFieldOptionItem[],
  customOptions: AssetFieldOptionItem[],
  discoveredValues: string[]
): AssetFieldOptionItem[] {
  const merged: AssetFieldOptionItem[] = [...defaults];

  const addIfMissing = (item: AssetFieldOptionItem) => {
    const val = item.value.trim();
    const lbl = item.label.trim();
    if (!val && !lbl) return;

    const alreadyExists = merged.some(
      (existing) =>
        areStringsEquivalent(existing.value, val) ||
        areStringsEquivalent(existing.label, lbl)
    );
    if (!alreadyExists) {
      merged.push({ ...item, value: val || lbl, label: lbl || val });
    }
  };

  customOptions.forEach(addIfMissing);
  discoveredValues.forEach((raw) => {
    if (raw && raw.trim()) {
      addIfMissing({ value: raw.trim(), label: raw.trim(), isDefault: false });
    }
  });

  return merged;
}

/**
 * Mescla opções padrão, opções persistidas em `asset_options` e descrições já usadas em `computers`.
 */
export async function getMergedAssetOptions(companyId?: string | null): Promise<{
  deviceTypes: AssetFieldOptionItem[];
  operatingSystems: AssetFieldOptionItem[];
}> {
  const optionWhere = companyId
    ? { OR: [{ company_id: null }, { company_id: companyId }] }
    : undefined;

  const computerWhere = companyId
    ? { asset: { company_id: companyId } }
    : undefined;

  const [savedOptions, existingComputers] = await Promise.all([
    prisma.assetOption.findMany({
      where: optionWhere,
      orderBy: { label: "asc" },
    }),
    prisma.computer.findMany({
      where: computerWhere,
      select: { device_type: true, os_name: true },
    }),
  ]);

  const savedDeviceTypes: AssetFieldOptionItem[] = savedOptions
    .filter((o) => o.category === "DEVICE_TYPE")
    .map((o) => ({ id: o.id, value: o.value, label: o.label, isDefault: false }));

  const savedOperatingSystems: AssetFieldOptionItem[] = savedOptions
    .filter((o) => o.category === "OPERATING_SYSTEM")
    .map((o) => ({ id: o.id, value: o.value, label: o.label, isDefault: false }));

  const usedDeviceTypes = existingComputers
    .map((c) => c.device_type || "")
    .filter(Boolean);

  const usedOperatingSystems = existingComputers
    .map((c) => c.os_name || "")
    .filter(Boolean);

  return {
    deviceTypes: mergeDistinctOptions(DEFAULT_DEVICE_TYPES, savedDeviceTypes, usedDeviceTypes),
    operatingSystems: mergeDistinctOptions(
      DEFAULT_OPERATING_SYSTEMS,
      savedOperatingSystems,
      usedOperatingSystems
    ),
  };
}

export async function loadAssetFormCatalogs(companyId?: string | null) {
  const [companies, locations, departments, users, requesters, assetResponsibles, mergedOptions] =
    await Promise.all([
      prisma.company.findMany({
        select: { id: true, corporate_name: true, trade_name: true, cnpj: true },
        orderBy: { trade_name: "asc" },
      }),
      prisma.location.findMany({
        select: { id: true, name: true, company_id: true },
        orderBy: { name: "asc" },
      }),
      prisma.department.findMany({
        select: { id: true, name: true, company_id: true, location_id: true },
        orderBy: { name: "asc" },
      }),
      prisma.user.findMany({
        select: { id: true, name: true, email: true },
        orderBy: { name: "asc" },
      }),
      prisma.requester.findMany({
        select: { id: true, name: true, job_title: true, department_name: true },
        orderBy: { name: "asc" },
      }),
      prisma.asset.findMany({
        where: { responsible_name: { not: null } },
        select: { responsible_name: true },
      }),
      getMergedAssetOptions(companyId),
    ]);

  const manualResponsibles: Array<{ name: string; sublabel?: string | null }> = [];
  const addManual = (name?: string | null, sublabel?: string | null) => {
    const trimmed = name?.trim();
    if (!trimmed) return;
    if (manualResponsibles.some((m) => areStringsEquivalent(m.name, trimmed))) return;
    manualResponsibles.push({ name: trimmed, sublabel: sublabel || null });
  };

  requesters.forEach((r) => addManual(r.name, r.job_title || r.department_name));
  assetResponsibles.forEach((a) => addManual(a.responsible_name, "Responsável manual"));
  manualResponsibles.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  return {
    companies,
    locations,
    departments,
    users,
    manualResponsibles,
    deviceTypes: mergedOptions.deviceTypes,
    operatingSystems: mergedOptions.operatingSystems,
  };
}
