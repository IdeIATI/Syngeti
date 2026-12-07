import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { invalidateAssetsCache } from "@/app/api/assets/route";
import { resolveCurrentUser } from "@/lib/currentUser";
import { canAdmin, canRead, canWrite, isAdminRole } from "@/lib/permissions";
import { validateUniqueAssetIdentifiers } from "@/lib/assetValidation";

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

    const updateData: any = {
      name: data.name.trim(),
      type: data.type,
      asset_tag: data.asset_tag?.trim() || null,
      manufacturer: data.manufacturer?.trim() || null,
      model: data.model?.trim() || null,
      serial_number: data.serial_number?.trim() || null,
      status: data.status || "IN_USE",
      ...(data.company_id && isAdminRole(role) ? { company_id: data.company_id } : {}),
      location_id: data.location_id || null,
      department_id: data.department_id || null,
      user_id: data.user_id || null,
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
            memory_mb: data.memory_mb ? parseInt(data.memory_mb, 10) : null,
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
            memory_mb: data.memory_mb ? parseInt(data.memory_mb, 10) : null,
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
