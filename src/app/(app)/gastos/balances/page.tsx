import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { CuentasTabs } from "@/components/expenses/gastos-tabs";
import { BalanceView } from "@/components/expenses/balance-view";

export const metadata: Metadata = { title: "Mi balance · MAMANÍ CLUB" };

/** Cuentas → Mi balance (adonde lleva el "Ver detalle" de Debés / Te deben): solo lo mío. */
export default function MiBalancePage() {
  return (
    <>
      <PageHeader eyebrow="Gastos" title="Cuentas" />
      <CuentasTabs />
      <BalanceView mode="mine" />
    </>
  );
}
