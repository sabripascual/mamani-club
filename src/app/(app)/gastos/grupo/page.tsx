import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { CuentasTabs } from "@/components/expenses/gastos-tabs";
import { BalanceView } from "@/components/expenses/balance-view";

export const metadata: Metadata = { title: "Cuentas del grupo · MAMANÍ CLUB" };

/** Cuentas → Grupo: deudas de todo el grupo y transferencias entre las demás. */
export default function GrupoPage() {
  return (
    <>
      <PageHeader eyebrow="Gastos" title="Cuentas" />
      <CuentasTabs />
      <BalanceView mode="group" />
    </>
  );
}
