"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { Eye, Trash2, Copy, Loader2 } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";

export default function RowActions({
  id,
  route,
  cloneHref,
  cloneTitle,
}: {
  id: string;
  route: string;
  cloneHref?: string;
  cloneTitle?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [isCloning, setIsCloning] = useState(false);

  useEffect(() => {
    setIsCloning(false);
  }, [pathname]);

  useEffect(() => {
    if (!isCloning) return;
    const timer = setTimeout(() => setIsCloning(false), 8000);
    return () => clearTimeout(timer);
  }, [isCloning]);

  const handleDelete = async () => {
    if (!confirm("Deseja realmente excluir este registro?")) return;
    try {
      const res = await fetch(`/api/${route}/${id}`, { method: "DELETE" });
      if (res.ok) {
        router.refresh();
      } else {
        alert("Erro ao excluir.");
      }
    } catch (err) {
      console.error(err);
    }
  };

  const viewPath = route === "tickets" ? `/service-desk/${id}` : route === "assets" ? `/cmdb/${id}` : `/${route}/${id}`;

  return (
    <div className="flex justify-end gap-2">
      {cloneHref && (
        <Link
          href={cloneHref}
          prefetch={false}
          aria-busy={isCloning}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
              return;
            }
            if (isCloning) {
              e.preventDefault();
              return;
            }
            setIsCloning(true);
          }}
          className={`p-2 rounded-lg transition-colors ${
            isCloning
              ? "text-primary bg-primary/15 cursor-wait"
              : "text-muted-foreground hover:text-primary hover:bg-primary/10"
          }`}
          title={cloneTitle || "Clonar registro"}
          aria-label={cloneTitle || "Clonar registro"}
        >
          {isCloning ? (
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
          ) : (
            <Copy className="w-4 h-4" />
          )}
        </Link>
      )}
      <Link 
        href={viewPath}
        prefetch={false}
        className="p-2 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-lg transition-colors"
        title="Visualizar/Editar"
      >
        <Eye className="w-4 h-4" />
      </Link>
      <button 
        onClick={handleDelete}
        className="p-2 text-muted-foreground hover:text-danger hover:bg-danger/10 rounded-lg transition-colors"
        title="Excluir"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );
}
