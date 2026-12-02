"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

function Tabs({ tabs, grid }: { tabs: { href: string; label: string; active: boolean }[]; grid?: boolean }) {
  return (
    <nav aria-label="Secciones" className={cn("mb-6 rounded-full bg-white/70 p-1 ring-1 ring-graphite/10", grid ? "grid grid-cols-3" : "inline-flex")}>
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} aria-current={t.active ? "page" : undefined}
          className={cn("inline-flex h-10 items-center justify-center rounded-full px-4 text-sm font-semibold whitespace-nowrap transition", grid && "px-2", t.active ? "bg-graphite text-cream" : "text-graphite/60")}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** Menú Juntadas: el registro de juntadas · Cuentas. */
export function GastosTabs() {
  const pathname = usePathname();
  return <Tabs tabs={[
    { href: "/gastos", label: "Juntadas", active: pathname === "/gastos" },
    { href: "/gastos/balances", label: "Cuentas", active: false },
  ]} />;
}

/** Cuentas: Mi balance (por defecto) · Grupo · Tu historial. */
export function CuentasTabs() {
  const pathname = usePathname();
  return <Tabs grid tabs={[
    { href: "/gastos/balances", label: "Mi balance", active: pathname.startsWith("/gastos/balances") },
    { href: "/gastos/grupo", label: "Grupo", active: pathname.startsWith("/gastos/grupo") },
    { href: "/gastos/historial", label: "Tu historial", active: pathname.startsWith("/gastos/historial") },
  ]} />;
}
