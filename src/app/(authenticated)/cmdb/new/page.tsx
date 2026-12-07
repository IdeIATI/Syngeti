import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Mail, ArrowRight, Copy, ArrowLeft } from "lucide-react";
import { resolveCurrentUser } from "@/lib/currentUser";
import { canAdmin, canWrite, isAdminRole } from "@/lib/permissions";
import { loadAssetFormCatalogs } from "@/lib/assetOptions";
import AssetForm from "./AssetForm";

export const dynamic = "force-dynamic";

export default async function NewAssetPage({
  searchParams,
}: {
  searchParams: Promise<{ cloneFrom?: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session) {
    redirect("/login");
  }

  const resolvedSearch = await searchParams;
  const cloneFromId = resolvedSearch?.cloneFrom?.trim() || "";

  const currentUser = await resolveCurrentUser(session);
  const isAdmin = isAdminRole(currentUser?.role);
  if (currentUser && !isAdmin && !canWrite(currentUser.permissions, "cmdb")) {
    redirect("/cmdb");
  }

  // Buscar dados para popular os selects e eventual equipamento de origem em paralelo
  const [catalogs, sourceAsset] = await Promise.all([
    loadAssetFormCatalogs(isAdmin ? undefined : currentUser?.company_id),
    cloneFromId
      ? prisma.asset.findUnique({
          where: { id: cloneFromId },
          include: {
            computer: {
              select: {
                os_name: true,
                os_version: true,
                processor: true,
                memory_mb: true,
                storage_gb: true,
                device_type: true,
                domain_workgroup: true,
                physical_location: true,
              },
            },
            network_device: {
              select: {
                firmware: true,
                port_count: true,
              },
            },
            printer: {
              select: {
                is_network: true,
              },
            },
          },
        })
      : Promise.resolve(null),
  ]);

  const allowedCompanies = catalogs.companies.filter(
    (c) => isAdmin || !currentUser?.company_id || c.id === currentUser.company_id
  );
  const canCreateCatalog = !currentUser || isAdmin || canWrite(currentUser.permissions, "cmdb");
  const canCreateCompany =
    !currentUser ||
    isAdmin ||
    canAdmin(currentUser.permissions, "cmdb") ||
    canAdmin(currentUser.permissions, "branding") ||
    canAdmin(currentUser.permissions, "users");

  // Somente clona se pertence à empresa permitida; limpa identificadores únicos e ignora históricos/credenciais
  const isCloneAllowed =
    sourceAsset && (isAdmin || !currentUser?.company_id || sourceAsset.company_id === currentUser.company_id);

  const cloneSource = isCloneAllowed
    ? {
        id: sourceAsset.id,
        code: sourceAsset.asset_tag || sourceAsset.internal_id,
        name: sourceAsset.name,
      }
    : null;

  const initialCloneData = isCloneAllowed
    ? {
        name: sourceAsset.name,
        type: sourceAsset.type,
        asset_tag: "",
        manufacturer: sourceAsset.manufacturer || "",
        model: sourceAsset.model || "",
        serial_number: "",
        status: sourceAsset.status || "IN_USE",
        company_id: isAdmin ? sourceAsset.company_id : currentUser?.company_id || sourceAsset.company_id,
        location_id: sourceAsset.location_id || "",
        department_id: sourceAsset.department_id || "",
        user_id: sourceAsset.user_id || "",
        responsible_name: sourceAsset.responsible_name || "",
        responsible_type: sourceAsset.responsible_type || "",
        purchase_date: sourceAsset.purchase_date ? sourceAsset.purchase_date.toISOString() : "",
        warranty_end: sourceAsset.warranty_end ? sourceAsset.warranty_end.toISOString() : "",
        purchase_value: sourceAsset.purchase_value || "",
        notes: sourceAsset.notes || "",
        computer: sourceAsset.computer
          ? {
              ...sourceAsset.computer,
              hostname: "",
              ip_address: "",
              mac_address: "",
            }
          : null,
        network_device: sourceAsset.network_device
          ? {
              ...sourceAsset.network_device,
              ip_address: "",
              mac_address: "",
            }
          : null,
        printer: sourceAsset.printer
          ? {
              ...sourceAsset.printer,
              ip_address: "",
              mac_address: "",
            }
          : null,
      }
    : undefined;

  return (
    <div className="min-h-screen bg-background py-8">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Banner de atalho para Gestão de E-mails e Acessos a PCs */}
        {!cloneSource && (
          <div className="mb-6 p-4 rounded-xl bg-primary-soft/50 border border-primary/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/15 text-primary flex items-center justify-center shrink-0">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-foreground">Gestão de E-mails & Acessos a Computadores</h4>
                <p className="text-xs text-muted-foreground">
                  Cadastre contas de e-mail dos domínios (@empresa.com.br), senhas criptografadas em cofre e vínculos com usuários e PCs.
                </p>
              </div>
            </div>
            <Link
              href="/pc-access?tab=emails"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-primary-foreground bg-primary hover:bg-primary-hover rounded-lg transition-colors whitespace-nowrap shadow-sm"
            >
              Acessar E-mails & Senhas
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        <div className="flex items-center gap-3 mb-6">
          <Link
            href="/cmdb"
            className="p-2 rounded-lg border border-border bg-surface text-muted-foreground hover:text-foreground transition-colors"
            title="Voltar para o Inventário (CMDB)"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
              {cloneSource && <Copy className="w-5 h-5 text-primary" />}
              <span>
                {cloneSource
                  ? `Novo equipamento a partir de ${cloneSource.code}`
                  : "Cadastrar Novo Ativo"}
              </span>
            </h2>
            {cloneSource && (
              <p className="text-xs text-muted-foreground mt-0.5">
                Equipamento base: {cloneSource.name}. Preencha os identificadores únicos e revise antes de salvar.
              </p>
            )}
          </div>
        </div>

        <AssetForm
          key={cloneSource ? `clone-${cloneSource.id}` : "new-asset"}
          companies={allowedCompanies}
          locations={catalogs.locations}
          departments={catalogs.departments}
          users={catalogs.users}
          manualResponsibles={catalogs.manualResponsibles}
          deviceTypes={catalogs.deviceTypes}
          operatingSystems={catalogs.operatingSystems}
          canCreateCatalog={canCreateCatalog}
          canCreateCompany={canCreateCompany}
          initialData={initialCloneData}
          cloneSource={cloneSource}
        />
      </div>
    </div>
  );
}
