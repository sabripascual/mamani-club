import { redirect } from "next/navigation";

/** La antigua pantalla de Balances ahora es Cuentas → Mi balance (los avisos viejos siguen llevando acá). */
export default function BalancesRedirect() {
  redirect("/gastos");
}
