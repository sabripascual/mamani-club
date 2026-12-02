"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

// `mod`: también las ven las moderadoras.
const TABS = [
  { href: "/admin/solicitudes", label: "Solicitudes", mod: false },
  { href: "/admin/integrantes", label: "Integrantes", mod: false },
  { href: "/admin/notificaciones", label: "Notificaciones", mod: true },
  { href: "/admin/categorias", label: "Categorías", mod: true },
  { href: "/admin/auditoria", label: "Auditoría", mod: false },
  { href: "/admin/datos", label: "Datos", mod: false },
];

export function AdminTabs({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  return (
    <nav className="-mx-5 mt-3 mb-6 overflow-x-auto px-5 lg:mx-0 lg:px-0">
      <ul className="flex gap-2">
        {TABS.filter((t) => isAdmin || t.mod).map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              className={cn(
                "inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold whitespace-nowrap transition",
                pathname.startsWith(t.href) ? "bg-graphite text-cream" : "bg-white/70 text-graphite/70 hover:text-graphite",
              )}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
