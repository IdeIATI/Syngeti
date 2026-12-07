import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { NextResponse } from "next/server";
import { resolveCurrentUser } from "@/lib/currentUser";
import { canAdmin, isAdminRole } from "@/lib/permissions";
import { cleanCnpj, isValidCnpj } from "@/lib/cnpj";
import { areStringsEquivalent } from "@/lib/normalize";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
    const companies = await prisma.company.findMany({
      where: isAdmin ? undefined : { id: user.company_id },
      select: {
        id: true,
        corporate_name: true,
        trade_name: true,
        cnpj: true,
        email: true,
      },
      orderBy: { trade_name: "asc" },
    });

    return NextResponse.json(companies);
  } catch (error: any) {
    console.error("GET /api/companies error:", error);
    return NextResponse.json({ error: "Erro ao listar empresas" }, { status: 500 });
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

    const canCreateCompany =
      isAdminRole(user.role) ||
      canAdmin(user.permissions, "cmdb") ||
      canAdmin(user.permissions, "branding") ||
      canAdmin(user.permissions, "users");

    if (!canCreateCompany) {
      return NextResponse.json(
        { error: "Apenas administradores autorizados podem cadastrar novas empresas contábeis." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const corporateName = typeof body.corporate_name === "string" ? body.corporate_name.trim() : "";
    const tradeName = typeof body.trade_name === "string" ? body.trade_name.trim() : "";
    const rawCnpj = typeof body.cnpj === "string" ? body.cnpj.trim() : "";
    const cnpjDigits = cleanCnpj(rawCnpj);
    const email = typeof body.email === "string" ? body.email.trim() : "";

    if (corporateName.length < 3 || corporateName.length > 150) {
      return NextResponse.json(
        { error: "A Razão Social deve ter entre 3 e 150 caracteres.", field: "corporate_name" },
        { status: 400 }
      );
    }

    if (tradeName.length < 2 || tradeName.length > 150) {
      return NextResponse.json(
        { error: "O Nome Fantasia deve ter entre 2 e 150 caracteres.", field: "trade_name" },
        { status: 400 }
      );
    }

    if (!isValidCnpj(cnpjDigits)) {
      return NextResponse.json(
        {
          error: "CNPJ inválido. Informe um CNPJ real com 14 dígitos e dígitos verificadores válidos.",
          field: "cnpj",
        },
        { status: 400 }
      );
    }

    if (email && !EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { error: "E-mail corporativo inválido.", field: "email" },
        { status: 400 }
      );
    }

    const existingCompanies = await prisma.company.findMany({
      select: { id: true, corporate_name: true, trade_name: true, cnpj: true },
    });

    const dupCnpj = existingCompanies.find((c) => cleanCnpj(c.cnpj) === cnpjDigits);
    if (dupCnpj) {
      return NextResponse.json(
        {
          error: `Já existe uma empresa cadastrada com este CNPJ (${dupCnpj.trade_name || dupCnpj.corporate_name}).`,
          field: "cnpj",
        },
        { status: 409 }
      );
    }

    const dupName = existingCompanies.find(
      (c) =>
        areStringsEquivalent(c.corporate_name, corporateName) ||
        areStringsEquivalent(c.trade_name, tradeName)
    );
    if (dupName) {
      const sameCorp = areStringsEquivalent(dupName.corporate_name, corporateName);
      return NextResponse.json(
        {
          error: sameCorp
            ? `Já existe uma empresa com a Razão Social "${dupName.corporate_name}".`
            : `Já existe uma empresa com o Nome Fantasia "${dupName.trade_name}".`,
          field: sameCorp ? "corporate_name" : "trade_name",
        },
        { status: 409 }
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      const company = await tx.company.create({
        data: {
          corporate_name: corporateName,
          trade_name: tradeName,
          cnpj: cnpjDigits,
          email: email || null,
        },
        select: {
          id: true,
          corporate_name: true,
          trade_name: true,
          cnpj: true,
          email: true,
        },
      });

      await tx.sentinelaAuditLog.create({
        data: {
          action: "CREATE_COMPANY",
          user_id: user.id,
          user_name: user.name,
          user_email: user.email,
          details: JSON.stringify({
            company_id: company.id,
            corporate_name: company.corporate_name,
            trade_name: company.trade_name,
            cnpj: company.cnpj,
          }),
        },
      });

      return company;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error: any) {
    console.error("POST /api/companies error:", error);
    if (error?.code === "P2002") {
      return NextResponse.json(
        { error: "Já existe uma empresa cadastrada com este CNPJ.", field: "cnpj" },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Erro ao cadastrar empresa contábil" }, { status: 500 });
  }
}
