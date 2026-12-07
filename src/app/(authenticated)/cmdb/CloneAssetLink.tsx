"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Copy, Loader2 } from "lucide-react";

export default function CloneAssetLink({
  href,
  className,
  title,
}: {
  href: string;
  className?: string;
  title?: string;
}) {
  const pathname = usePathname();
  const [isNavigating, setIsNavigating] = useState(false);

  useEffect(() => {
    setIsNavigating(false);
  }, [pathname]);

  useEffect(() => {
    if (!isNavigating) return;
    const timer = setTimeout(() => setIsNavigating(false), 8000);
    return () => clearTimeout(timer);
  }, [isNavigating]);

  return (
    <Link
      href={href}
      prefetch={false}
      aria-busy={isNavigating}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
          return;
        }
        if (isNavigating) {
          e.preventDefault();
          return;
        }
        setIsNavigating(true);
      }}
      className={`${className || ""} ${isNavigating ? "opacity-80 cursor-wait" : ""}`.trim()}
      title={title}
    >
      {isNavigating ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
          <span>Preparando cópia...</span>
        </>
      ) : (
        <>
          <Copy className="w-4 h-4" />
          <span>Clonar equipamento</span>
        </>
      )}
    </Link>
  );
}
