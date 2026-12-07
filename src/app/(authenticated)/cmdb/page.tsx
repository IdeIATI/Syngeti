import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { resolveCurrentUser } from "@/lib/currentUser";
import { canRead, canWrite, isAdminRole } from "@/lib/permissions";
import { Server, Monitor, Printer, Network, ChevronLeft, ChevronRight, Boxes, Copy, CheckCircle2 } from "lucide-react";
import RowActions from "../problems/RowActions";
import CMDBFilters from "./CMDBFilters";
import CMDBReportButton from "@/components/cmdb/CMDBReportButton";

export const dynamic = "force-dynamic";

export default async function CMDBPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; type?: string; page?: string; created?: string; clonedFrom?: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const currentUser = await resolveCurrentUser(session);
  const isAdmin = isAdminRole(currentUser?.role);
  if (currentUser && !isAdmin && !canRead(currentUser.permissions, "cmdb")) {
    redirect("/dashboard");
  }
  const canCreateAsset = !currentUser || isAdmin || canWrite(currentUser.permissions, "cmdb");

  const resolvedSearch = await searchParams;
  const page = Number(resolvedSearch.page) || 1;
  const take = 10;
  const skip = (page - 1) * take;

  const where: any = {};

  if (!isAdmin && currentUser?.company_id) {
    where.company_id = currentUser.company_id;
  }

  if (resolvedSearch.q) {
    where.OR = [
      { name: { contains: resolvedSearch.q, mode: "insensitive" } },
      { asset_tag: { contains: resolvedSearch.q, mode: "insensitive" } },
      { internal_id: { contains: resolvedSearch.q, mode: "insensitive" } },
      { serial_number: { contains: resolvedSearch.q, mode: "insensitive" } },
    ];
  }

  if (resolvedSearch.status) {
    where.status = resolvedSearch.status;
  }

  if (resolvedSearch.type) {
    where.type = resolvedSearch.type;
  }

  const [assets, totalCount] = await Promise.all([
    prisma.asset.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true } },
        department: { select: { id: true, name: true } },
      },
      orderBy: { created_at: 'desc' },
      skip,
      take,
    }),
    prisma.asset.count({ where }),
  ]);

  const totalPages = Math.ceil(totalCount / take);

  return (
    <div className="flex flex-col gap-6">
      {/* Header Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-surface p-6 rounded-xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Link
              href="/cmdb"
              className="px-3 py-1 rounded-lg text-xs font-bold bg-primary/10 text-primary border border-primary/20 flex items-center gap-1.5"
            >
              <Server className="w-3.5 h-3.5" />
              Ativos & Equipamentos
            </Link>
            <Link
              href="/cmdb/stock"
              className="px-3 py-1 rounded-lg text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-surface-hover border border-border transition-all flex items-center gap-1.5"
            >
              <Boxes className="w-3.5 h-3.5" />
              Peças & Estoque de TI
            </Link>
          </div>
          <h2 className="text-2xl font-bold text-foreground">Inventário Corporativo (CMDB)</h2>
          <p className="text-sm text-muted-foreground mt-1">Gerencie todos os hardwares, dispositivos e ativos da organização.</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <CMDBReportButton currentUserName={currentUser?.name || session.user?.name || "Administrador"} />
          <Link 
            href="/cmdb/stock"
            className="border border-border bg-surface-hover text-foreground px-4 py-2.5 rounded-lg text-sm font-semibold hover:border-primary/40 transition-colors shadow-sm flex items-center gap-2"
          >
            <Boxes className="w-4 h-4 text-primary" />
            Estoque de Peças
          </Link>
          {canCreateAsset && (
            <Link 
              href="/cmdb/new" 
              className="bg-primary text-primary-foreground px-5 py-2.5 rounded-lg text-sm font-semibold hover:bg-primary-hover transition-colors shadow-sm"
            >
              + Cadastrar Ativo
            </Link>
          )}
        </div>
      </div>

      {resolvedSearch.created && (
        <div className="bg-success/10 border border-success/30 text-success px-4 py-3 rounded-xl text-sm font-semibold flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            {resolvedSearch.clonedFrom
              ? `Novo equipamento "${resolvedSearch.created}" cadastrado com sucesso a partir de "${resolvedSearch.clonedFrom}".`
              : `Equipamento "${resolvedSearch.created}" cadastrado com sucesso.`}
          </span>
        </div>
      )}

      <CMDBFilters />
      
      {/* Table */}
      <div className="bg-surface shadow-sm border border-border rounded-xl overflow-hidden flex flex-col">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border">
            <thead className="bg-surface-hover">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-bold text-muted-foreground uppercase tracking-wider">Patrimônio</th>
                <th className="px-6 py-4 text-left text-xs font-bold text-muted-foreground uppercase tracking-wider">Tipo</th>
                <th className="px-6 py-4 text-left text-xs font-bold text-muted-foreground uppercase tracking-wider">Equipamento</th>
                <th className="px-6 py-4 text-left text-xs font-bold text-muted-foreground uppercase tracking-wider">Status</th>
                <th className="px-6 py-4 text-left text-xs font-bold text-muted-foreground uppercase tracking-wider">Responsável/Local</th>
                <th className="px-6 py-4 text-right text-xs font-bold text-muted-foreground uppercase tracking-wider">Ações</th>
              </tr>
            </thead>
            <tbody className="bg-surface divide-y divide-border">
              {assets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">
                    Nenhum ativo encontrado para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                assets.map((asset) => (
                  <tr key={asset.id} className="hover:bg-surface-hover transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-foreground">
                      {asset.asset_tag || asset.internal_id}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground">
                      <span className="flex items-center gap-2">
                        {asset.type === 'COMPUTER' && <Monitor className="w-4 h-4" />}
                        {asset.type === 'PRINTER' && <Printer className="w-4 h-4" />}
                        {asset.type === 'NETWORK' && <Network className="w-4 h-4" />}
                        {asset.type === 'OTHER' && <Server className="w-4 h-4" />}
                        {asset.type}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link href={`/cmdb/${asset.id}`} className="font-semibold text-primary hover:underline">
                          {asset.name}
                        </Link>
                        {asset.cloned_from_code && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-primary bg-primary-soft border border-primary/25 px-1.5 py-0.5 rounded">
                            <Copy className="w-2.5 h-2.5" />
                            Clonado de {asset.cloned_from_code}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {asset.manufacturer} {asset.model} {asset.serial_number ? `(S/N: ${asset.serial_number})` : ''}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold border ${
                        asset.status === 'IN_USE' ? 'bg-success/10 text-success border-success/20' :
                        asset.status === 'IN_STOCK' ? 'bg-info/10 text-info border-info/20' :
                        asset.status === 'MAINTENANCE' ? 'bg-warning/10 text-warning border-warning/20' :
                        'bg-muted text-muted-foreground border-border'
                      }`}>
                        {asset.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground">
                      {asset.user?.name ? (
                        asset.user.name
                      ) : asset.responsible_name ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="text-foreground font-medium">{asset.responsible_name}</span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-warning/10 text-warning border border-warning/25">
                            Manual
                          </span>
                        </span>
                      ) : (
                        asset.department?.name || "Não atribuído"
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      <RowActions
                        id={asset.id}
                        route="assets"
                        cloneHref={canCreateAsset ? `/cmdb/new?cloneFrom=${asset.id}` : undefined}
                        cloneTitle="Clonar equipamento"
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="bg-surface-hover px-6 py-4 border-t border-border flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              Mostrando {skip + 1} até {Math.min(skip + take, totalCount)} de {totalCount} ativos
            </span>
            <div className="flex items-center gap-2">
              {page > 1 ? (
                <Link href={`/cmdb?page=${page - 1}${resolvedSearch.q ? `&q=${resolvedSearch.q}` : ''}`} className="p-2 border border-border rounded bg-surface hover:bg-surface-hover text-foreground">
                  <ChevronLeft className="w-4 h-4" />
                </Link>
              ) : (
                <button disabled className="p-2 border border-border/50 rounded bg-surface/50 text-muted-foreground cursor-not-allowed">
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}
              
              <span className="text-sm font-medium px-4">Página {page} de {totalPages}</span>

              {page < totalPages ? (
                <Link href={`/cmdb?page=${page + 1}${resolvedSearch.q ? `&q=${resolvedSearch.q}` : ''}`} className="p-2 border border-border rounded bg-surface hover:bg-surface-hover text-foreground">
                  <ChevronRight className="w-4 h-4" />
                </Link>
              ) : (
                <button disabled className="p-2 border border-border/50 rounded bg-surface/50 text-muted-foreground cursor-not-allowed">
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
