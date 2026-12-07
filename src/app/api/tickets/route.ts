import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { NextResponse } from "next/server";
import { resolveCurrentUser } from "@/lib/currentUser";
import { canRead, canWrite, isAdminRole } from "@/lib/permissions";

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
    if (!isAdmin && !canRead(user.permissions, "service_desk")) {
      return NextResponse.json({ error: "Sem permissão para visualizar chamados" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim() || "";
    const status = searchParams.get("status")?.trim() || "";
    const priority = searchParams.get("priority")?.trim() || "";
    const type = searchParams.get("type")?.trim() || "";
    const assigned_to_id = searchParams.get("assigned_to_id")?.trim() || "";
    const category_id = searchParams.get("category_id")?.trim() || "";
    const department_id = searchParams.get("department_id")?.trim() || "";
    const startDate = searchParams.get("startDate")?.trim() || "";
    const endDate = searchParams.get("endDate")?.trim() || "";

    const where: any = {};

    if (!isAdmin && user.company_id) {
      where.company_id = user.company_id;
    }

    if (status && status !== "ALL") {
      where.status = status;
    }

    if (priority && priority !== "ALL") {
      where.priority = priority;
    }

    if (type && type !== "ALL") {
      where.type = type;
    }

    if (category_id && category_id !== "ALL") {
      where.category_id = category_id;
    }

    if (department_id && department_id !== "ALL") {
      where.group_id = department_id;
    }

    if (startDate || endDate) {
      where.created_at = {};
      if (startDate) {
        where.created_at.gte = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        where.created_at.lte = end;
      }
    }

    if (assigned_to_id) {
      if (assigned_to_id === "UNASSIGNED") {
        where.AND = [
          { assigned_to_id: null },
          { OR: [{ assigned_to_name: null }, { assigned_to_name: "" }] }
        ];
      } else if (assigned_to_id !== "ALL") {
        where.OR = [
          { assigned_to_id: assigned_to_id },
          { assigned_to_name: assigned_to_id }
        ];
      }
    }

    if (search) {
      where.OR = [
        { code: { contains: search } },
        { title: { contains: search } },
        { description: { contains: search } },
        { requester: { name: { contains: search } } },
        { requester_name: { contains: search } },
        { assigned_to: { name: { contains: search } } },
        { assigned_to_name: { contains: search } },
      ];
    }

    const isExport = searchParams.get("export") === "true" || searchParams.get("isExport") === "true";
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const maxLimit = isExport ? 5000 : 100;
    const limit = Math.min(maxLimit, Math.max(1, parseInt(searchParams.get("limit") || (isExport ? "1000" : "50"), 10)));
    const skip = (page - 1) * limit;

    const [tickets, total] = await Promise.all([
      prisma.ticket.findMany({
        where,
        include: {
          requester: {
            select: { id: true, name: true, email: true }
          },
          assigned_to: {
            select: { id: true, name: true, email: true }
          },
          category: true,
          asset: {
            select: { id: true, name: true, internal_id: true, asset_tag: true, type: true }
          },
          department: true,
          items: {
            select: { id: true, description: true, quantity: true, unit: true, notes: true, status: true }
          },
          cloned_from: {
            select: { id: true, code: true, title: true }
          },
          _count: {
            select: { comments: true }
          }
        },
        orderBy: { created_at: "desc" },
        skip,
        take: limit
      }),
      prisma.ticket.count({ where })
    ]);

    return NextResponse.json({
      tickets,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error: any) {
    console.error("GET /api/tickets error:", error);
    return NextResponse.json({ error: "Erro ao listar chamados" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await req.json();

    // Buscar o usuário real, permissões e empresa para multi-tenancy
    const user = await resolveCurrentUser(session);
    if (!user) {
      return NextResponse.json({ error: "Usuário inválido" }, { status: 400 });
    }

    const isAdmin = isAdminRole(user.role);
    if (!isAdmin && !canWrite(user.permissions, "service_desk")) {
      return NextResponse.json(
        { error: "Você não possui permissão para criar ou clonar chamados." },
        { status: 403 }
      );
    }

    if (!body.title?.trim() || !body.description?.trim()) {
      return NextResponse.json(
        { error: "Título e descrição do chamado são obrigatórios." },
        { status: 400 }
      );
    }

    // Validação de rastreabilidade e isolamento multi-tenant para clonagem
    let sourceTicket: { id: string; code: string; company_id: string } | null = null;
    if (body.cloned_from_id && String(body.cloned_from_id).trim() !== "") {
      sourceTicket = await prisma.ticket.findUnique({
        where: { id: String(body.cloned_from_id).trim() },
        select: { id: true, code: true, company_id: true },
      });

      if (!sourceTicket) {
        return NextResponse.json(
          { error: "Chamado original informado para clonagem não foi encontrado." },
          { status: 404 }
        );
      }

      if (!isAdmin && sourceTicket.company_id !== user.company_id) {
        return NextResponse.json(
          { error: "Sem permissão para clonar chamados de outra empresa/CNPJ." },
          { status: 403 }
        );
      }
    }

    // Resolução de Solicitante (em clones usa o solicitante atual/selecionado, nunca datas ou históricos antigos)
    let targetRequesterId = user.id;
    let targetRequesterName = body.requester_name?.trim() || null;

    if (body.requester_id && body.requester_id.trim() !== "") {
      const cleanReqId = body.requester_id.trim();
      const reqUser = await prisma.user.findUnique({ where: { id: cleanReqId } });
      if (reqUser) {
        targetRequesterId = reqUser.id;
        if (!targetRequesterName) targetRequesterName = reqUser.name;
      } else {
        const reqPerson = await prisma.requester.findUnique({ where: { id: cleanReqId } });
        if (reqPerson) {
          targetRequesterId = user.id;
          targetRequesterName = reqPerson.name;
        }
      }
    } else if (targetRequesterName) {
      targetRequesterId = user.id;
    } else {
      targetRequesterName = user.name;
    }

    // Formata descrição + itens solicitados + anexos explicitamente selecionados (se houver)
    let finalDescription = body.description.trim();
    if (body.requested_items && Array.isArray(body.requested_items) && body.requested_items.length > 0) {
      const itemsList = body.requested_items.map((item: any, idx: number) => {
        const qty = item.quantity ? ` (Qtd: ${item.quantity})` : '';
        const cat = item.category ? ` [${item.category}]` : '';
        const details = item.details ? ` - ${item.details}` : '';
        return `${idx + 1}. ${item.name}${qty}${cat}${details}`;
      }).join('\n');

      finalDescription = `${finalDescription}\n\n--- ITENS / RECURSOS SOLICITADOS ---\n${itemsList}`;
    }

    if (
      sourceTicket &&
      Array.isArray(body.selected_attachments) &&
      body.selected_attachments.length > 0
    ) {
      const selectedList = body.selected_attachments
        .map((att: any) => String(att || "").trim())
        .filter(Boolean);
      if (selectedList.length > 0) {
        finalDescription = `${finalDescription}\n\n--- ANEXOS SELECIONADOS (${sourceTicket.code}) ---\n${selectedList.join("\n")}`;
      }
    }

    const normalizedItems =
      body.items && Array.isArray(body.items) && body.items.length > 0
        ? body.items
            .filter((it: any) => it.description?.trim())
            .map((it: any) => ({
              description: it.description.trim(),
              quantity: Math.max(1, parseInt(it.quantity, 10) || 1),
              unit: it.unit?.trim() || "UN",
              notes: it.notes?.trim() || it.observation?.trim() || null,
              status: "PENDING",
              asset_id: it.asset_id || null,
            }))
        : [];

    // Criação transacional com geração segura de código único (evita colisão em concorrência)
    let ticket: any = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        ticket = await prisma.$transaction(async (tx) => {
          const [lastTicket, count] = await Promise.all([
            tx.ticket.findFirst({
              where: { code: { startsWith: "CH-" } },
              orderBy: { code: "desc" },
              select: { code: true },
            }),
            tx.ticket.count(),
          ]);

          const lastNum = lastTicket?.code
            ? parseInt(lastTicket.code.replace(/[^0-9]/g, ""), 10) || 0
            : 0;
          const nextNum = Math.max(lastNum, count) + 1 + attempt;
          const code = `CH-${String(nextNum).padStart(7, "0")}`;
          const now = new Date();

          const created = await tx.ticket.create({
            data: {
              code,
              title: body.title.trim(),
              description: finalDescription,
              type: body.type || "INCIDENT",
              urgency: body.urgency || "MEDIUM",
              impact: body.impact || "MEDIUM",
              priority: body.priority || "MEDIUM",
              // Clones sempre iniciam em status Aberto (NEW) sem datas de encerramento
              status: sourceTicket ? "NEW" : (body.status || "NEW"),
              resolved_at: null,
              closed_at: null,
              requester_id: targetRequesterId,
              requester_name: targetRequesterName,
              assigned_to_id: body.assigned_to_id || null,
              assigned_to_name: body.assigned_to_name?.trim() || null,
              company_id: user.company_id,
              asset_id: body.asset_id || null,
              group_id: body.group_id || null,
              category_id: body.category_id || null,
              cloned_from_id: sourceTicket?.id || null,
              cloned_from_code: sourceTicket?.code || null,
              cloned_by_id: sourceTicket ? user.id : null,
              cloned_by_name: sourceTicket ? user.name : null,
              cloned_at: sourceTicket ? now : null,
              items: normalizedItems.length > 0 ? { create: normalizedItems } : undefined,
            },
            include: {
              requester: true,
              assigned_to: true,
              category: true,
              asset: true,
              department: true,
              cloned_from: {
                select: { id: true, code: true, title: true },
              },
              items: {
                include: { asset: true },
              },
            },
          });

          await tx.ticketComment.create({
            data: {
              ticket_id: created.id,
              author_id: user.id,
              content: sourceTicket
                ? `Chamado aberto por clonagem a partir de ${sourceTicket.code} por ${user.name}. Status inicial "${created.status}" e prioridade "${created.priority}".`
                : `Chamado aberto com status "${created.status}" e prioridade "${created.priority}".`,
              is_internal: true,
            },
          });

          if (sourceTicket) {
            await tx.sentinelaAuditLog.create({
              data: {
                action: "CLONE_TICKET",
                user_id: user.id,
                user_name: user.name,
                user_email: user.email,
                details: JSON.stringify({
                  new_ticket_id: created.id,
                  new_code: created.code,
                  source_ticket_id: sourceTicket.id,
                  source_code: sourceTicket.code,
                  company_id: user.company_id,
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
          continue;
        }
        throw txErr;
      }
    }

    // Auto-alimenta catálogo de itens reutilizáveis (fora da transação crítica)
    if (body.items && Array.isArray(body.items)) {
      for (const it of body.items) {
        if (it.description && typeof it.description === "string" && it.description.trim()) {
          const desc = it.description.trim();
          prisma.itemCatalog
            .findFirst({
              where: { name: { equals: desc, mode: "insensitive" } },
            })
            .then((existing) => {
              if (!existing) {
                prisma.itemCatalog
                  .create({
                    data: {
                      name: desc,
                      unit: it.unit?.trim() || "UN",
                      notes: it.notes?.trim() || it.observation?.trim() || null,
                      company_id: user.company_id,
                    },
                  })
                  .catch(() => {});
              }
            })
            .catch(() => {});
        }
      }
    }

    return NextResponse.json(ticket, { status: 201 });
  } catch (error: any) {
    console.error("Ticket creation error:", error);
    return NextResponse.json({ error: "Erro ao abrir chamado" }, { status: 500 });
  }
}
