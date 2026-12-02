import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { ActionCard } from "@/components/ui/action-card";
import { GastosTabs } from "@/components/expenses/gastos-tabs";
import { BalanceView } from "@/components/expenses/balance-view";

export const metadata: Metadata = { title: "Mi balance · MAMANÍ CLUB" };

/** Cuentas → Mi balance (lo que se abre por defecto): solo lo mío. */
export default function MiBalancePage() {
  return (
    <>
      <PageHeader eyebrow="Gastos" title="Cuentas" />
      <ActionCard href="/gastos/nuevo" className="mb-6" title="Nueva juntada" subtitle="Creá la juntada y cargá el primer gasto" />
      <GastosTabs />
      <BalanceView mode="mine" />
    </>
  );
}
