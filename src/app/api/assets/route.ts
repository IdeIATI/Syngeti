import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { NextResponse } from "next/server";
import { areStringsEquivalent } from "@/lib/normalize";
import { resolveCurrentUser } from "@/lib/currentUser";
import { canRead, canWrite, isAdminRole } from "@/lib/permissions";
import { validateUniqueAssetIdentifiers, validateAssetTechnicalFields } from "@/lib/assetValidation";
import { memoryGbToMb } from "@/lib/assetMemory";

// Cache em memória de ativos para aceleração de telas e comboboxes
let cachedAssets: { data: any; expiresAt: number } | null = null;

export function invalidateAssetsCache() {
  cachedAssets = null;
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const user = await resolveCurrentUser(session);
    if (!user) {
      return NextResponse.json({ error: "Usuário inválido" }, { status: 401 });
    }

    const isAdmin = isAdminRole(user.role);
    if (!isAdmin && !canRead(user.permissions, "cmdb")) {
      return NextResponse.json({ error: "Sem permissão para visualizar equipamentos" }, { status: 403 });
    }

    if (isAdmin && cachedAssets && cachedAssets.expiresAt > Date.now()) {
      return NextResponse.json(cachedAssets.data);
    }

    const assets = await prisma.asset.findMany({
      where: isAdmin ? undefined : { company_id: user.company_id },
      include: {
        computer: true,
        network_device: true,
        printer: true,
        department: true,
        location: true,
        user: true,
        cloned_from: {
          select: { id: true, name: true, internal_id: true, asset_tag: true },
        },
      },
      orderBy: { name: "asc" },
    });

    if (isAdmin) {
      cachedAssets = {
        data: assets,
        expiresAt: Date.now() + 60 * 1000,
      };
    }

    return NextResponse.json(assets);
  } catch (error: any) {
    console.error("GET /api/assets error:", error);
    return NextResponse.json({ error: "Erro ao listar ativos" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const user = await resolveCurrentUser(session);
    if (!user) {
      return NextResponse.json({ error: "Usuário inválido" }, { status: 401 });
    }

    const isAdmin = isAdminRole(user.role);
    if (!isAdmin && !canWrite(user.permissions, "cmdb")) {
      return NextResponse.json(
        { error: "Você não possui permissão para cadastrar ou clonar equipamentos." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const isClone = Boolean(body.is_clone || body.cloned_from_id);
    const isStrict = Boolean(isClone || body.strict_validation);

    let sourceAsset: { id: string; internal_id: string; asset_tag: string | null; company_id: string } | null = null;
    if (body.cloned_from_id && String(body.cloned_from_id).trim() !== "") {
      sourceAsset = await prisma.asset.findUnique({
        where: { id: String(body.cloned_from_id).trim() },
        select: { id: true, internal_id: true, asset_tag: true, company_id: true },
      });
      if (!sourceAsset) {
        return NextResponse.json(
          { error: "Equipamento original informado para clonagem não foi encontrado." },
          { status: 404 }
        );
      }
      if (!isAdmin && sourceAsset.company_id !== user.company_id) {
        return NextResponse.json(
          { error: "Sem permissão para clonar equipamento de outra empresa/CNPJ." },
          { status: 403 }
        );
      }
    }

    if (isStrict) {
      if (!body.name?.trim()) {
        return NextResponse.json(
          { error: "Nome do equipamento é obrigatório.", field: "name" },
          { status: 400 }
        );
      }

      if (isClone && !body.asset_tag?.trim()) {
        return NextResponse.json(
          {
            error: "O identificador patrimonial único é obrigatório ao clonar um equipamento.",
            field: "asset_tag",
          },
          { status: 400 }
        );
      }

      const validation = await validateUniqueAssetIdentifiers({
        asset_tag: body.asset_tag,
        serial_number: body.serial_number,
        hostname: body.hostname,
        ip_address: body.ip_address,
        mac_address: body.mac_address,
      });

      if (!validation.valid) {
        return NextResponse.json(
          { error: validation.error, field: validation.field },
          { status: 409 }
        );
      }

      const techValidation = validateAssetTechnicalFields({
        ip_address: body.ip_address,
        mac_address: body.mac_address,
        storage_gb: body.storage_gb,
        memory_gb: body.memory_gb,
        purchase_date: body.purchase_date,
        warranty_end: body.warranty_end,
      });

      if (!techValidation.valid) {
        return NextResponse.json(
          { error: techValidation.error, field: techValidation.field },
          { status: 400 }
        );
      }
    } else {
      // Fluxo legado não-estrito (criação rápida inline via SmartSelect)
      if (body.asset_tag && body.asset_tag.trim()) {
        const existingTag = await prisma.asset.findFirst({
          where: { asset_tag: body.asset_tag.trim() },
        });
        if (existingTag) {
          return NextResponse.json({ ...existingTag, _alreadyExisted: true }, { status: 200 });
        }
      } else if (body.name && body.name.trim()) {
        const allAssets = await prisma.asset.findMany({
          select: { id: true, name: true, internal_id: true, asset_tag: true },
        });
        const existing = allAssets.find((a) => areStringsEquivalent(a.name, body.name.trim()));
        if (existing) {
          return NextResponse.json({ ...existing, _alreadyExisted: true }, { status: 200 });
        }
      }
    }

    const defaultCompany = await prisma.company.findFirst();
    const targetCompanyId = isAdmin
      ? body.company_id || user.company_id || defaultCompany?.id
      : user.company_id;

    if (!targetCompanyId) {
      return NextResponse.json({ error: "Empresa/unidade obrigatória." }, { status: 400 });
    }

    const validLocationId = body.location_id ? String(body.location_id).trim() : "";
    if (validLocationId) {
      const loc = await prisma.location.findUnique({
        where: { id: validLocationId },
        select: { id: true, company_id: true },
      });
      if (!loc || loc.company_id !== targetCompanyId) {
        return NextResponse.json(
          { error: "A localização física selecionada não pertence à empresa do equipamento.", field: "location_id" },
          { status: 400 }
        );
      }
    }

    const validDepartmentId = body.department_id ? String(body.department_id).trim() : "";
    if (validDepartmentId) {
      const dept = await prisma.department.findUnique({
        where: { id: validDepartmentId },
        select: { id: true, company_id: true },
      });
      if (!dept || dept.company_id !== targetCompanyId) {
        return NextResponse.json(
          { error: "O departamento selecionado não pertence à empresa do equipamento.", field: "department_id" },
          { status: 400 }
        );
      }
    }

    let resolvedUserId: string | null = null;
    let resolvedResponsibleName: string | null = null;
    let resolvedResponsibleType: string | null = null;

    const rawUserId = body.user_id ? String(body.user_id).trim() : "";
    const rawResponsibleName = body.responsible_name ? String(body.responsible_name).trim() : "";

    if (rawUserId) {
      const linkedUser = await prisma.user.findUnique({
        where: { id: rawUserId },
        select: { id: true },
      });
      if (!linkedUser) {
        return NextResponse.json(
          { error: "Usuário responsável selecionado não foi encontrado.", field: "user_id" },
          { status: 400 }
        );
      }
      resolvedUserId = linkedUser.id;
      resolvedResponsibleType = "USER";
    } else if (rawResponsibleName) {
      resolvedResponsibleName = rawResponsibleName;
      resolvedResponsibleType = "MANUAL";
    }

    let resolvedMemoryMb: number | null = null;
    if (body.memory_gb !== undefined) {
      const ramParsed = memoryGbToMb(body.memory_gb);
      if (!ramParsed.valid) {
        return NextResponse.json({ error: ramParsed.error, field: "memory_gb" }, { status: 400 });
      }
      resolvedMemoryMb = ramParsed.memoryMb;
    } else if (body.memory_mb) {
      resolvedMemoryMb = parseInt(body.memory_mb, 10) || null;
    }

    const assetType = body.type || "OTHER";
    const hasComputerSpecs = Boolean(
      body.hostname ||
        body.ip_address ||
        body.mac_address ||
        body.os_name ||
        body.os_version ||
        body.processor ||
        body.memory_gb ||
        body.memory_mb ||
        body.storage_gb ||
        body.device_type ||
        body.domain_workgroup ||
        body.physical_location
    );
    const hasNetworkSpecs = Boolean(
      body.ip_address || body.mac_address || body.firmware || body.port_count
    );
    const hasPrinterSpecs = Boolean(
      body.ip_address || body.mac_address || body.is_network !== undefined
    );

    let asset: any = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        asset = await prisma.$transaction(async (tx) => {
          const [lastAsset, count] = await Promise.all([
            tx.asset.findFirst({
              where: { internal_id: { startsWith: "AST-" } },
              orderBy: { internal_id: "desc" },
              select: { internal_id: true },
            }),
            tx.asset.count(),
          ]);

          const lastNum = lastAsset?.internal_id
            ? parseInt(lastAsset.internal_id.replace(/[^0-9]/g, ""), 10) || 0
            : 0;
          const nextNum = Math.max(lastNum, count) + 1 + attempt;
          const internal_id = `AST-${String(nextNum).padStart(4, "0")}`;
          const now = new Date();

          const assetData: any = {
            internal_id,
            name: body.name?.trim() || "Novo Equipamento",
            type: assetType,
            asset_tag: body.asset_tag?.trim() || null,
            manufacturer: body.manufacturer?.trim() || null,
            model: body.model?.trim() || null,
            serial_number: body.serial_number?.trim() || null,
            status: body.status || "IN_USE",
            purchase_date: body.purchase_date ? new Date(body.purchase_date) : null,
            warranty_end: body.warranty_end ? new Date(body.warranty_end) : null,
            purchase_value: body.purchase_value ? parseFloat(body.purchase_value) : null,
            notes: body.notes?.trim() || null,
            company_id: targetCompanyId,
            location_id: validLocationId || null,
            department_id: validDepartmentId || null,
            user_id: resolvedUserId,
            responsible_name: resolvedResponsibleName,
            responsible_type: resolvedResponsibleType,
            cloned_from_id: sourceAsset?.id || null,
            cloned_from_code: sourceAsset ? sourceAsset.asset_tag || sourceAsset.internal_id : null,
            cloned_by_id: sourceAsset ? user.id : null,
            cloned_by_name: sourceAsset ? user.name : null,
            cloned_at: sourceAsset ? now : null,
          };

          if (assetType === "COMPUTER" && hasComputerSpecs) {
            assetData.computer = {
              create: {
                hostname: body.hostname?.trim() || null,
                ip_address: body.ip_address?.trim() || null,
                mac_address: body.mac_address?.trim() || null,
                os_name: body.os_name?.trim() || null,
                os_version: body.os_version?.trim() || null,
                processor: body.processor?.trim() || null,
                memory_mb: resolvedMemoryMb,
                storage_gb: body.storage_gb ? parseInt(body.storage_gb, 10) : null,
                device_type: body.device_type?.trim() || "DESKTOP",
                domain_workgroup: body.domain_workgroup?.trim() || "WORKGROUP",
                physical_location: body.physical_location?.trim() || null,
              },
            };
          } else if (assetType === "NETWORK" && hasNetworkSpecs) {
            assetData.network_device = {
              create: {
                ip_address: body.ip_address?.trim() || null,
                mac_address: body.mac_address?.trim() || null,
                firmware: body.firmware?.trim() || null,
                port_count: body.port_count ? parseInt(body.port_count, 10) : null,
              },
            };
          } else if (assetType === "PRINTER" && hasPrinterSpecs) {
            assetData.printer = {
              create: {
                ip_address: body.ip_address?.trim() || null,
                mac_address: body.mac_address?.trim() || null,
                is_network: body.is_network !== undefined ? Boolean(body.is_network) : true,
                page_count: 0,
              },
            };
          }

          const created = await tx.asset.create({
            data: assetData,
            include: {
              computer: true,
              network_device: true,
              printer: true,
              cloned_from: {
                select: { id: true, name: true, internal_id: true, asset_tag: true },
              },
            },
          });

          if (sourceAsset) {
            await tx.sentinelaAuditLog.create({
              data: {
                action: "CLONE_ASSET",
                user_id: user.id,
                user_name: user.name,
                user_email: user.email,
                details: JSON.stringify({
                  new_asset_id: created.id,
                  new_internal_id: created.internal_id,
                  new_asset_tag: created.asset_tag,
                  source_asset_id: sourceAsset.id,
                  source_code: sourceAsset.asset_tag || sourceAsset.internal_id,
                  company_id: targetCompanyId,
                  cloned_at: now.toISOString(),
                }),
              },
            });
          }

          return created;
        });
        break;
      } catch (txErr: any) {
        if (txErr?.code === "P2002" && attempt < 2) {
          const target = String(txErr?.meta?.target || "");
          if (target.includes("asset_tag")) {
            return NextResponse.json(
              { error: "Número de patrimônio já cadastrado.", field: "asset_tag" },
              { status: 409 }
            );
          }
          continue;
        }
        throw txErr;
      }
    }

    invalidateAssetsCache();
    return NextResponse.json(asset, { status: 201 });
  } catch (error: any) {
    console.error("Asset creation error:", error);
    return NextResponse.json({ error: "Erro ao criar ativo" }, { status: 500 });
  }
}
