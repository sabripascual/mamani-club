"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** Cuentas: Mi balance (por defecto) · Grupo · Tu historial. */
export function GastosTabs() {
  const pathname = usePathname();
  const tabs = [
    { href: "/gastos", label: "Mi balance", active: pathname === "/gastos" },
    { href: "/gastos/grupo", label: "Grupo", active: pathname.startsWith("/gastos/grupo") },
    { href: "/gastos/historial", label: "Tu historial", active: pathname.startsWith("/gastos/historial") },
  ];
  return (
    <nav aria-label="Cuentas" className="mb-6 grid grid-cols-3 rounded-full bg-white/70 p-1 ring-1 ring-graphite/10">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} aria-current={t.active ? "page" : undefined}
          className={cn("inline-flex h-10 items-center justify-center rounded-full px-2 text-sm font-semibold whitespace-nowrap transition", t.active ? "bg-graphite text-cream" : "text-graphite/60")}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
