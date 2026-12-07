import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Monitor, Copy } from "lucide-react";
import { resolveCurrentUser } from "@/lib/currentUser";
import { canAdmin, canRead, canWrite, isAdminRole } from "@/lib/permissions";
import { loadAssetFormCatalogs } from "@/lib/assetOptions";
import AssetForm from "../new/AssetForm";
import CloneAssetLink from "../CloneAssetLink";

export const dynamic = "force-dynamic";

export default async function EditAssetPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const { id } = await params;

  const currentUser = await resolveCurrentUser(session);
  const isAdmin = isAdminRole(currentUser?.role);
  if (currentUser && !isAdmin && !canRead(currentUser.permissions, "cmdb")) {
    redirect("/dashboard");
  }

  const [asset, catalogs] = await Promise.all([
    prisma.asset.findUnique({
      where: { id },
      include: {
        computer: true,
        network_device: true,
        printer: true,
        cloned_from: {
          select: { id: true, name: true, internal_id: true, asset_tag: true },
        },
      },
    }),
    loadAssetFormCatalogs(isAdmin ? undefined : currentUser?.company_id),
  ]);

  if (!asset) notFound();

  if (!isAdmin && currentUser?.company_id && asset.company_id !== currentUser.company_id) {
    redirect("/cmdb");
  }

  const canCreateOrEdit = !currentUser || isAdmin || canWrite(currentUser.permissions, "cmdb");
  const canCreateCompany =
    !currentUser ||
    isAdmin ||
    canAdmin(currentUser.permissions, "cmdb") ||
    canAdmin(currentUser.permissions, "branding") ||
    canAdmin(currentUser.permissions, "users");

  const formattedCompanies = catalogs.companies
    .filter((c) => isAdmin || !currentUser?.company_id || c.id === currentUser.company_id)
    .map((c) => ({
      id: c.id,
      name: c.trade_name || c.corporate_name,
      corporate_name: c.corporate_name,
      trade_name: c.trade_name,
      cnpj: c.cnpj,
    }));

  return (
    <div className="flex flex-col gap-6 max-w-4xl mx-auto w-full">
      <div className="bg-surface p-6 rounded-xl border border-border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            href="/cmdb"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-primary mb-2 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar para o Inventário (CMDB)
          </Link>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-2xl font-bold text-foreground">
              {asset.name}{" "}
              <span className="text-sm font-mono text-primary ml-1">
                ({asset.asset_tag || asset.internal_id})
              </span>
            </h2>
            {asset.cloned_from_code && (
              <Link
                href={asset.cloned_from_id ? `/cmdb/${asset.cloned_from_id}` : "#"}
                className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-md bg-primary-soft text-primary border border-primary/25 hover:opacity-90 transition-opacity"
                title={asset.cloned_by_name ? `Clonado por ${asset.cloned_by_name}` : "Equipamento clonado"}
              >
                <Copy className="w-3 h-3" />
                <span>Clonado de #{asset.cloned_from_code}</span>
              </Link>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Visualize e atualize as informações técnicas e patrimoniais do equipamento.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          {canCreateOrEdit && (
            <CloneAssetLink
              href={`/cmdb/new?cloneFrom=${asset.id}`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-surface-2 text-foreground border border-border hover:border-primary/40 hover:text-primary transition-colors"
              title="Clonar especificações deste equipamento para um novo cadastro"
            />
          )}
          {asset.type === "COMPUTER" && (
            <Link
              href="/pc-access"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-colors"
            >
              <Monitor className="w-4 h-4" />
              Acessos & Senhas do PC
            </Link>
          )}
        </div>
      </div>

      <AssetForm
        companies={formattedCompanies}
        locations={catalogs.locations}
        departments={catalogs.departments}
        users={catalogs.users}
        manualResponsibles={catalogs.manualResponsibles}
        deviceTypes={catalogs.deviceTypes}
        operatingSystems={catalogs.operatingSystems}
        canCreateCatalog={canCreateOrEdit}
        canCreateCompany={canCreateCompany}
        initialData={asset}
        assetId={asset.id}
      />
    </div>
  );
}
