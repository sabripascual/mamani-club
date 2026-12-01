import { describe, expect, it } from "vitest";
import { countableDataset, filterDataset, financialSummary, moneyFlow, type Dataset } from "./compute";

const categories = [{ id: "c", parent_id: null, code: "comida", name: "Comida", kind: "gasto" }];
const members = ["ana", "bea"].map((id) => ({ id, status: "active" }));

/** Ana paga cada gasto y lo comparten las dos: Bea le debe la mitad. */
function ds(...js: { id: string; date: string; ends?: string; amount?: number; settled?: number }[]): Dataset {
  const d: Dataset = { juntadas: [], gastos: [], shares: [], attendees: [], nets: [], settlements: [], categories, members };
  for (const j of js) {
    d.juntadas.push({ id: j.id, title: j.id, occurred_on: j.date, ends_on: j.ends ?? null, type_id: "t", created_by: "ana" });
    d.attendees.push({ juntada_id: j.id, member_id: "ana" }, { juntada_id: j.id, member_id: "bea" });
    if (!j.amount) continue;
    d.gastos.push({ id: `g-${j.id}`, juntada_id: j.id, category_id: "c", base_amount_cents: j.amount, fx_rate: 1, paid_by: "ana", created_by: "ana" });
    d.shares.push({ expense_id: `g-${j.id}`, member_id: "ana", amount_cents: j.amount / 2, is_participant: true },
      { expense_id: `g-${j.id}`, member_id: "bea", amount_cents: j.amount / 2, is_participant: true });
    const owed = j.amount / 2 - (j.settled ?? 0);
    if (j.settled) d.settlements.push({ juntada_id: j.id, amount_cents: j.settled, from_member: "bea" });
    if (owed) d.nets.push({ juntada_id: j.id, member_id: "bea", net_cents: -owed }, { juntada_id: j.id, member_id: "ana", net_cents: owed });
  }
  return d;
}

// Hoy es sábado 2026-11-28.
const today = "2026-11-28";

describe("juntadas que cuentan para estadísticas y rankings", () => {
  it("solo las que tienen al menos un gasto", () => {
    const r = countableDataset(ds({ id: "con", date: "2026-11-01", amount: 1000 }, { id: "sin", date: "2026-11-02" }), today);
    expect(r.juntadas.map((j) => j.id)).toEqual(["con"]);
  });
  it("una juntada cuenta desde el día siguiente a su fecha", () => {
    const d = ds({ id: "viernes", date: "2026-11-27", amount: 1000 }, { id: "hoy", date: "2026-11-28", amount: 1000 });
    expect(countableDataset(d, today).juntadas.map((j) => j.id)).toEqual(["viernes"]);
  });
  it("si dura varios días, cuenta desde el día siguiente a su fin", () => {
    const d = ds({ id: "jue-a-sab", date: "2026-11-26", ends: "2026-11-28", amount: 1000 });
    expect(countableDataset(d, "2026-11-28").juntadas).toHaveLength(0);
    expect(countableDataset(d, "2026-11-29").juntadas).toHaveLength(1);
  });
  it("una futura o en curso no cuenta aunque tenga gastos", () => {
    expect(countableDataset(ds({ id: "futura", date: "2026-12-05", amount: 1000 }), today).juntadas).toHaveLength(0);
  });
  it("una pasada sin gastos empieza a contar cuando se le carga uno", () => {
    expect(countableDataset(ds({ id: "j", date: "2026-11-01" }), today).juntadas).toHaveLength(0);
    expect(countableDataset(ds({ id: "j", date: "2026-11-01", amount: 500 }), today).juntadas).toHaveLength(1);
  });
  it("total, cantidad y promedio salen solo de las que cuentan; sin juntadas, promedio 0", () => {
    const d = ds({ id: "a", date: "2026-11-01", amount: 1000 }, { id: "b", date: "2026-11-10", amount: 3000 }, { id: "futura", date: "2026-12-05", amount: 9000 });
    const fin = financialSummary(countableDataset(d, today));
    expect([fin.count, fin.totalCents, fin.avgPerExpenseCents]).toEqual([2, 4000, 2000]);
    expect(financialSummary(countableDataset(ds({ id: "f", date: "2026-12-05", amount: 1 }), today)).avgPerExpenseCents).toBe(0);
  });
});

describe("pendiente y ya transferido", () => {
  it("incluyen juntadas futuras o en curso apenas se carga el gasto o se marca el pago", () => {
    // El asado es el sábado; el jueves Sabri carga la carne: la deuda aparece ya.
    const d = ds({ id: "asado", date: "2026-11-28", amount: 2000, settled: 400 });
    const flow = moneyFlow(filterDataset(d, { from: "2026-01-01", to: undefined }), "bea");
    expect(flow).toEqual({ pendingCents: 600, settledCents: 400, iOweCents: 600, owedToMeCents: 0 });
    expect(countableDataset(d, "2026-11-26").juntadas).toHaveLength(0); // pero en estadísticas, recién el domingo
    expect(moneyFlow(d, "ana").owedToMeCents).toBe(600);
  });
});
