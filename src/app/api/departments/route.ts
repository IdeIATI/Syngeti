import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { NextResponse } from "next/server";
import { resolveCurrentUser } from "@/lib/currentUser";
import { areStringsEquivalent } from "@/lib/normalize";
import { canWrite, isAdminRole } from "@/lib/permissions";

let cachedDepartments: any[] | null = null;
let departmentsCacheTime = 0;
const CACHE_TTL_MS = 60 * 1000;

export function invalidateDepartmentsCache() {
  cachedDepartments = null;
  departmentsCacheTime = 0;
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
    if (!targetCompanyId && isAdmin && cachedDepartments && now - departmentsCacheTime < CACHE_TTL_MS) {
      return NextResponse.json(cachedDepartments, {
        headers: {
          "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
        },
      });
    }

    const departments = await prisma.department.findMany({
      where: targetCompanyId ? { company_id: targetCompanyId } : undefined,
      include: {
        location: true,
      },
      orderBy: { name: "asc" },
    });

    if (!targetCompanyId && isAdmin) {
      cachedDepartments = departments;
      departmentsCacheTime = now;
    }

    return NextResponse.json(departments, {
      headers: {
        "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
      },
    });
  } catch (error: any) {
    console.error("GET /api/departments error:", error);
    return NextResponse.json({ error: "Erro ao listar departamentos" }, { status: 500 });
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
    const canCreateDept =
      isAdmin ||
      canWrite(user.permissions, "cmdb") ||
      canWrite(user.permissions, "users") ||
      canWrite(user.permissions, "service_desk");

    if (!canCreateDept) {
      return NextResponse.json(
        { error: "Você não possui permissão para cadastrar novos setores/departamentos." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const trimmedName = typeof body.name === "string" ? body.name.trim() : "";
    const locationId = body.location_id ? String(body.location_id).trim() : null;
    const requestedCompanyId = body.company_id ? String(body.company_id).trim() : "";
    const isStrict = Boolean(body.strict);

    if (trimmedName.length < 2 || trimmedName.length > 100) {
      return NextResponse.json(
        { error: "O nome do departamento/setor deve ter entre 2 e 100 caracteres." },
        { status: 400 }
      );
    }

    if (!isAdmin && requestedCompanyId && requestedCompanyId !== user.company_id) {
      return NextResponse.json(
        { error: "Sem permissão para cadastrar setor em outra empresa/unidade." },
        { status: 403 }
      );
    }

    let companyId = isAdmin
      ? requestedCompanyId || user.company_id
      : user.company_id;

    if (!companyId) {
      companyId = (await prisma.company.findFirst({ select: { id: true } }))?.id || "";
    }

    if (!companyId) {
      return NextResponse.json({ error: "Nenhuma empresa associada encontrada" }, { status: 400 });
    }

    const companyExists = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true },
    });
    if (!companyExists) {
      return NextResponse.json({ error: "Empresa informada não foi encontrada." }, { status: 404 });
    }

    let validLocationId: string | null = null;
    if (locationId) {
      const loc = await prisma.location.findUnique({
        where: { id: locationId },
        select: { id: true, company_id: true },
      });
      if (loc && loc.company_id === companyId) {
        validLocationId = loc.id;
      }
    }

    // Checar se já existe na mesma empresa (comparação tolerante a maiúsculas/minúsculas e acentos)
    const allInCompany = await prisma.department.findMany({ where: { company_id: companyId } });
    const existing = allInCompany.find((d) => areStringsEquivalent(d.name, trimmedName));

    if (existing) {
      if (isStrict) {
        return NextResponse.json(
          {
            error: `O setor "${existing.name}" já está cadastrado nesta empresa.`,
            existing,
          },
          { status: 409 }
        );
      }
      return NextResponse.json({ ...existing, _alreadyExisted: true }, { status: 200 });
    }

    const dept = await prisma.department.create({
      data: {
        name: trimmedName,
        company_id: companyId,
        location_id: validLocationId,
      },
    });

    invalidateDepartmentsCache();

    return NextResponse.json(dept, { status: 201 });
  } catch (error: any) {
    console.error("Department creation error:", error);
    return NextResponse.json({ error: "Erro ao criar departamento" }, { status: 500 });
  }
}
