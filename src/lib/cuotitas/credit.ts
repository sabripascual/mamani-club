/**
 * Cajita "Cuotitas" del Inicio (función pura, testeable): saldo de cuotitas y semáforo.
 *  - Saldo = lo que me deben de cuotitas − lo que debo (todas las cuotas sin pagar).
 *  - Semáforo, solo de lo que pago yo (mismo calendario que los recordatorios: del 1 al 5):
 *    🟢 al día · 🟡 vence pronto (cuota del mes sin pagar, días 1 a 5) · 🔴 atrasada.
 */
export type CreditRow = { member_id: string; creditor_id: string; due_month: string; amount_cents: number; paid: boolean };
export type CreditLight = "ok" | "soon" | "late";

const MONTH = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", month: "long" });
const monthName = (m: string) => MONTH.format(new Date(`${m.slice(0, 7)}-15T12:00:00Z`));

export function creditSummary(rows: CreditRow[], me: string, today: string, money: (c: number) => string) {
  const month = `${today.slice(0, 7)}-01`;
  const day = Number(today.slice(8, 10));
  const mine = rows.filter((r) => r.member_id === me && r.creditor_id !== me);
  const owedToMe = rows.filter((r) => r.creditor_id === me && r.member_id !== me && !r.paid).reduce((a, r) => a + r.amount_cents, 0);
  const unpaid = mine.filter((r) => !r.paid);
  const iOwe = unpaid.reduce((a, r) => a + r.amount_cents, 0);
  const dueNow = unpaid.filter((r) => r.due_month <= month);
  const dueCents = dueNow.reduce((a, r) => a + r.amount_cents, 0);
  const overdue = unpaid.some((r) => r.due_month < month);
  const paidThisMonth = mine.some((r) => r.paid && r.due_month === month);
  const next = unpaid.filter((r) => r.due_month > month).map((r) => r.due_month).sort()[0];

  const light: CreditLight = overdue || (dueCents > 0 && day > 5) ? "late" : dueCents > 0 ? "soon" : "ok";
  let line: string;
  if (dueCents > 0) {
    const when = light === "soon" ? "vence el 5" : overdue && day <= 5 ? "tenés cuotas atrasadas" : "venció el 5";
    line = `Este mes pagás ${money(dueCents)} · ${when}`;
  } else if (paidThisMonth) line = `Este mes ya pagaste ✓${next ? ` · próxima en ${monthName(next)}` : ""}`;
  else if (iOwe > 0) line = `Este mes no pagás nada${next ? ` · próxima en ${monthName(next)}` : ""}`;
  else line = "Te deben de cuotitas · este mes no pagás nada";

  return { show: iOwe > 0 || owedToMe > 0, balance: owedToMe - iOwe, iOwe, owedToMe, dueCents, light, line };
}
