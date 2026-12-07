import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { invalidateAssetsCache } from "@/app/api/assets/route";
import { resolveCurrentUser } from "@/lib/currentUser";
import { canAdmin, canRead, canWrite, isAdminRole } from "@/lib/permissions";
import { validateUniqueAssetIdentifiers, validateAssetTechnicalFields } from "@/lib/assetValidation";
import { memoryGbToMb } from "@/lib/assetMemory";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const resolvedParams = await params;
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

  try {
    const asset = await prisma.asset.findUnique({
      where: { id: resolvedParams.id },
      include: {
        computer: true,
        network_device: true,
        printer: true,
        department: true,
        location: true,
        user: { select: { id: true, name: true, email: true } },
        cloned_from: {
          select: { id: true, name: true, internal_id: true, asset_tag: true },
        },
      },
    });

    if (!asset) {
      return NextResponse.json({ error: "Equipamento não encontrado" }, { status: 404 });
    }

    if (!isAdmin && asset.company_id !== user.company_id) {
      return NextResponse.json({ error: "Acesso negado ao equipamento de outra empresa" }, { status: 403 });
    }

    return NextResponse.json(asset);
  } catch (error) {
    console.error("Error loading asset:", error);
    return NextResponse.json({ error: "Erro ao carregar equipamento" }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const resolvedParams = await params;
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await resolveCurrentUser(session);
  const role = (user?.role || session?.user?.role || "").toUpperCase();
  const hasPermission =
    isAdminRole(role) ||
    role.includes("GESTOR") ||
    role.includes("TEC") ||
    role === "TI" ||
    (user?.permissions ? canWrite(user.permissions, "cmdb") : false);

  if (!hasPermission) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const existing = await prisma.asset.findUnique({
      where: { id: resolvedParams.id },
      select: { id: true, company_id: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Equipamento não encontrado" }, { status: 404 });
    }

    if (!isAdminRole(role) && user?.company_id && existing.company_id !== user.company_id) {
      return NextResponse.json({ error: "Sem permissão para editar equipamento de outra empresa." }, { status: 403 });
    }

    const data = await request.json();

    if (!data.name || !data.type) {
      return NextResponse.json({ error: "Campos obrigatórios ausentes." }, { status: 400 });
    }

    const validation = await validateUniqueAssetIdentifiers({
      asset_tag: data.asset_tag,
      serial_number: data.serial_number,
      hostname: data.hostname,
      ip_address: data.ip_address,
      mac_address: data.mac_address,
      excludeAssetId: resolvedParams.id,
    });

    if (!validation.valid) {
      return NextResponse.json(
        { error: validation.error, field: validation.field },
        { status: 409 }
      );
    }

    const techValidation = validateAssetTechnicalFields({
      ip_address: data.ip_address,
      mac_address: data.mac_address,
      storage_gb: data.storage_gb,
      memory_gb: data.memory_gb,
      purchase_date: data.purchase_date,
      warranty_end: data.warranty_end,
    });

    if (!techValidation.valid) {
      return NextResponse.json(
        { error: techValidation.error, field: techValidation.field },
        { status: 400 }
      );
    }

    const targetCompanyId =
      data.company_id && isAdminRole(role) ? String(data.company_id).trim() : existing.company_id;

    const validLocationId = data.location_id ? String(data.location_id).trim() : "";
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

    const validDepartmentId = data.department_id ? String(data.department_id).trim() : "";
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

    const rawUserId = data.user_id ? String(data.user_id).trim() : "";
    const rawResponsibleName = data.responsible_name ? String(data.responsible_name).trim() : "";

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
    if (data.memory_gb !== undefined) {
      const ramParsed = memoryGbToMb(data.memory_gb);
      if (!ramParsed.valid) {
        return NextResponse.json({ error: ramParsed.error, field: "memory_gb" }, { status: 400 });
      }
      resolvedMemoryMb = ramParsed.memoryMb;
    } else if (data.memory_mb) {
      resolvedMemoryMb = parseInt(data.memory_mb, 10) || null;
    }

    const updateData: any = {
      name: data.name.trim(),
      type: data.type,
      asset_tag: data.asset_tag?.trim() || null,
      manufacturer: data.manufacturer?.trim() || null,
      model: data.model?.trim() || null,
      serial_number: data.serial_number?.trim() || null,
      status: data.status || "IN_USE",
      ...(data.company_id && isAdminRole(role) ? { company_id: targetCompanyId } : {}),
      location_id: validLocationId || null,
      department_id: validDepartmentId || null,
      user_id: resolvedUserId,
      responsible_name: resolvedResponsibleName,
      responsible_type: resolvedResponsibleType,
      purchase_date: data.purchase_date ? new Date(data.purchase_date) : null,
      warranty_end: data.warranty_end ? new Date(data.warranty_end) : null,
      purchase_value: data.purchase_value ? parseFloat(data.purchase_value) : null,
      notes: data.notes?.trim() || null,
    };

    if (data.type === "COMPUTER") {
      updateData.computer = {
        upsert: {
          create: {
            hostname: data.hostname?.trim() || null,
            ip_address: data.ip_address?.trim() || null,
            mac_address: data.mac_address?.trim() || null,
            os_name: data.os_name?.trim() || null,
            os_version: data.os_version?.trim() || null,
            processor: data.processor?.trim() || null,
            memory_mb: resolvedMemoryMb,
            storage_gb: data.storage_gb ? parseInt(data.storage_gb, 10) : null,
            device_type: data.device_type?.trim() || "DESKTOP",
            domain_workgroup: data.domain_workgroup?.trim() || "WORKGROUP",
            physical_location: data.physical_location?.trim() || null,
          },
          update: {
            hostname: data.hostname?.trim() || null,
            ip_address: data.ip_address?.trim() || null,
            mac_address: data.mac_address?.trim() || null,
            os_name: data.os_name?.trim() || null,
            os_version: data.os_version?.trim() || null,
            processor: data.processor?.trim() || null,
            memory_mb: resolvedMemoryMb,
            storage_gb: data.storage_gb ? parseInt(data.storage_gb, 10) : null,
            device_type: data.device_type?.trim() || "DESKTOP",
            domain_workgroup: data.domain_workgroup?.trim() || "WORKGROUP",
            physical_location: data.physical_location?.trim() || null,
          },
        },
      };
    } else if (data.type === "NETWORK") {
      updateData.network_device = {
        upsert: {
          create: {
            ip_address: data.ip_address?.trim() || null,
            mac_address: data.mac_address?.trim() || null,
            firmware: data.firmware?.trim() || null,
            port_count: data.port_count ? parseInt(data.port_count, 10) : null,
          },
          update: {
            ip_address: data.ip_address?.trim() || null,
            mac_address: data.mac_address?.trim() || null,
            firmware: data.firmware?.trim() || null,
            port_count: data.port_count ? parseInt(data.port_count, 10) : null,
          },
        },
      };
    } else if (data.type === "PRINTER") {
      updateData.printer = {
        upsert: {
          create: {
            ip_address: data.ip_address?.trim() || null,
            mac_address: data.mac_address?.trim() || null,
            is_network: data.is_network !== undefined ? Boolean(data.is_network) : true,
          },
          update: {
            ip_address: data.ip_address?.trim() || null,
            mac_address: data.mac_address?.trim() || null,
            is_network: data.is_network !== undefined ? Boolean(data.is_network) : true,
          },
        },
      };
    }

    const updated = await prisma.asset.update({
      where: { id: resolvedParams.id },
      data: updateData,
    });

    invalidateAssetsCache();
    return NextResponse.json(updated);
  } catch (error: any) {
    console.error("Error updating asset:", error);
    if (error.code === "P2002") {
      return NextResponse.json({ error: "Número de patrimônio já cadastrado.", field: "asset_tag" }, { status: 409 });
    }
    return NextResponse.json({ error: "Failed to update asset" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const resolvedParams = await params;
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await resolveCurrentUser(session);
  const role = (user?.role || session?.user?.role || "").toUpperCase();
  const hasPermission =
    isAdminRole(role) ||
    role.includes("GESTOR") ||
    role === "TI" ||
    (user?.permissions ? canAdmin(user.permissions, "cmdb") : false);

  if (!hasPermission) {
    return NextResponse.json({ error: "Unauthorized. Admins only." }, { status: 401 });
  }

  try {
    await prisma.asset.delete({ where: { id: resolvedParams.id } });
    invalidateAssetsCache();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting asset:", error);
    return NextResponse.json({ error: "Failed to delete asset" }, { status: 500 });
  }
}
