import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { NextResponse } from "next/server";
import { resolveCurrentUser } from "@/lib/currentUser";
import { canWrite, isAdminRole } from "@/lib/permissions";
import { areStringsEquivalent } from "@/lib/normalize";
import {
  DEFAULT_DEVICE_TYPES,
  DEFAULT_OPERATING_SYSTEMS,
  getMergedAssetOptions,
} from "@/lib/assetOptions";

export async function GET(req: Request) {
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
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category")?.trim();
    const requestedCompanyId = searchParams.get("company_id")?.trim() || "";
    const companyId = isAdmin ? requestedCompanyId || undefined : user.company_id;

    const merged = await getMergedAssetOptions(companyId);

    if (category === "DEVICE_TYPE") {
      return NextResponse.json(merged.deviceTypes);
    }
    if (category === "OPERATING_SYSTEM") {
      return NextResponse.json(merged.operatingSystems);
    }
    return NextResponse.json(merged);
  } catch (error: any) {
    console.error("GET /api/asset-options error:", error);
    return NextResponse.json({ error: "Erro ao listar opções de equipamento" }, { status: 500 });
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
        { error: "Sem permissão para cadastrar opções de equipamentos." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const category = typeof body.category === "string" ? body.category.trim().toUpperCase() : "";
    const rawLabel = typeof body.label === "string" ? body.label.trim() : "";
    const requestedCompanyId = body.company_id ? String(body.company_id).trim() : "";

    if (category !== "DEVICE_TYPE" && category !== "OPERATING_SYSTEM") {
      return NextResponse.json(
        { error: "Categoria inválida. Use DEVICE_TYPE ou OPERATING_SYSTEM." },
        { status: 400 }
      );
    }

    if (rawLabel.length < 2 || rawLabel.length > 80) {
      return NextResponse.json(
        { error: "A descrição deve ter entre 2 e 80 caracteres." },
        { status: 400 }
      );
    }

    if (!isAdmin && requestedCompanyId && requestedCompanyId !== user.company_id) {
      return NextResponse.json(
        { error: "Sem permissão para cadastrar opção em outra empresa." },
        { status: 403 }
      );
    }

    const targetCompanyId = isAdmin
      ? requestedCompanyId || user.company_id || null
      : user.company_id || null;

    const defaults =
      category === "DEVICE_TYPE" ? DEFAULT_DEVICE_TYPES : DEFAULT_OPERATING_SYSTEMS;

    const duplicateDefault = defaults.find(
      (d) => areStringsEquivalent(d.label, rawLabel) || areStringsEquivalent(d.value, rawLabel)
    );
    if (duplicateDefault) {
      return NextResponse.json(
        {
          error: `A opção "${duplicateDefault.label}" já existe na lista padrão.`,
          existing: duplicateDefault,
        },
        { status: 409 }
      );
    }

    const existingDb = await prisma.assetOption.findMany({
      where: {
        category,
        ...(targetCompanyId
          ? { OR: [{ company_id: null }, { company_id: targetCompanyId }] }
          : {}),
      },
    });

    const duplicateDb = existingDb.find(
      (o) => areStringsEquivalent(o.label, rawLabel) || areStringsEquivalent(o.value, rawLabel)
    );
    if (duplicateDb) {
      return NextResponse.json(
        {
          error: `A opção "${duplicateDb.label}" já está cadastrada.`,
          existing: duplicateDb,
        },
        { status: 409 }
      );
    }

    const created = await prisma.assetOption.create({
      data: {
        category,
        value: rawLabel,
        label: rawLabel,
        company_id: targetCompanyId,
        created_by: user.id,
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error: any) {
    console.error("POST /api/asset-options error:", error);
    return NextResponse.json({ error: "Erro ao salvar opção personalizada" }, { status: 500 });
  }
}
