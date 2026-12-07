import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { NextResponse } from "next/server";
import { resolveCurrentUser } from "@/lib/currentUser";
import { areStringsEquivalent } from "@/lib/normalize";
import { canWrite, isAdminRole } from "@/lib/permissions";

let cachedLocations: any[] | null = null;
let locationsCacheTime = 0;
const CACHE_TTL_MS = 60 * 1000;

export function invalidateLocationsCache() {
  cachedLocations = null;
  locationsCacheTime = 0;
}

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
    const requestedCompanyId = searchParams.get("company_id")?.trim() || "";
    const targetCompanyId = isAdmin ? requestedCompanyId : user.company_id;

    const now = Date.now();
    if (!targetCompanyId && isAdmin && cachedLocations && now - locationsCacheTime < CACHE_TTL_MS) {
      return NextResponse.json(cachedLocations, {
        headers: {
          "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
        },
      });
    }

    const locations = await prisma.location.findMany({
      where: targetCompanyId ? { company_id: targetCompanyId } : undefined,
      orderBy: { name: "asc" },
    });

    if (!targetCompanyId && isAdmin) {
      cachedLocations = locations;
      locationsCacheTime = now;
    }

    return NextResponse.json(locations, {
      headers: {
        "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
      },
    });
  } catch (error: any) {
    console.error("GET /api/locations error:", error);
    return NextResponse.json({ error: "Erro ao listar unidades" }, { status: 500 });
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
    const canCreateLocation =
      isAdmin || canWrite(user.permissions, "cmdb") || canWrite(user.permissions, "users");

    if (!canCreateLocation) {
      return NextResponse.json(
        { error: "Você não possui permissão para cadastrar localizações físicas." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const trimmedName = typeof body.name === "string" ? body.name.trim() : "";
    const trimmedAddress = typeof body.address === "string" ? body.address.trim() : "";
    const requestedCompanyId = body.company_id ? String(body.company_id).trim() : "";

    if (trimmedName.length < 2 || trimmedName.length > 120) {
      return NextResponse.json(
        { error: "O nome da localização física deve ter entre 2 e 120 caracteres.", field: "name" },
        { status: 400 }
      );
    }

    if (trimmedAddress.length > 250) {
      return NextResponse.json(
        { error: "O endereço/referência deve ter no máximo 250 caracteres.", field: "address" },
        { status: 400 }
      );
    }

    if (!isAdmin && requestedCompanyId && requestedCompanyId !== user.company_id) {
      return NextResponse.json(
        { error: "Sem permissão para cadastrar localização em outra empresa/unidade." },
        { status: 403 }
      );
    }

    const companyId = isAdmin
      ? requestedCompanyId || user.company_id
      : user.company_id;

    if (!companyId) {
      return NextResponse.json(
        { error: "Selecione a empresa contábil para vincular a localização física.", field: "company_id" },
        { status: 400 }
      );
    }

    const companyExists = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true },
    });
    if (!companyExists) {
      return NextResponse.json(
        { error: "Empresa vinculada não encontrada.", field: "company_id" },
        { status: 404 }
      );
    }

    const existingInCompany = await prisma.location.findMany({
      where: { company_id: companyId },
    });
    const duplicate = existingInCompany.find((l) => areStringsEquivalent(l.name, trimmedName));
    if (duplicate) {
      return NextResponse.json(
        {
          error: `A localização "${duplicate.name}" já está cadastrada para a empresa selecionada.`,
          field: "name",
          existing: duplicate,
        },
        { status: 409 }
      );
    }

    const location = await prisma.location.create({
      data: {
        name: trimmedName,
        address: trimmedAddress || null,
        company_id: companyId,
      },
    });

    invalidateLocationsCache();

    return NextResponse.json(location, { status: 201 });
  } catch (error: any) {
    console.error("POST /api/locations error:", error);
    return NextResponse.json({ error: "Erro ao cadastrar localização física" }, { status: 500 });
  }
}
