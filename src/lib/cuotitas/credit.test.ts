import { describe, expect, it } from "vitest";
import { creditSummary, type CreditRow } from "./credit";

const money = (c: number) => `$${c / 100}`;
const r = (o: Partial<CreditRow>): CreditRow => ({ member_id: "yo", creditor_id: "sabri", due_month: "2026-12-01", amount_cents: 500000, paid: false, ...o });

describe("Cajita Cuotitas del Inicio", () => {
  it("saldo negativo con lo que debo y lo de este mes, amarillo del 1 al 5", () => {
    const s = creditSummary([r({}), r({ due_month: "2027-01-01" })], "yo", "2026-12-03", money);
    expect([s.balance, s.light, s.line]).toEqual([-1000000, "soon", "Este mes pagás $5000 · vence el 5"]);
  });
  it("rojo después del 5 sin pagar", () => {
    expect(creditSummary([r({})], "yo", "2026-12-08", money)).toMatchObject({ light: "late", line: "Este mes pagás $5000 · venció el 5" });
  });
  it("rojo con cuotas de meses anteriores, aunque sea antes del 5", () => {
    const s = creditSummary([r({ due_month: "2026-11-01" }), r({})], "yo", "2026-12-02", money);
    expect([s.light, s.dueCents]).toEqual(["late", 1000000]);
  });
  it("verde si ya pagué este mes, con la próxima", () => {
    const s = creditSummary([r({ paid: true }), r({ due_month: "2027-01-01" })], "yo", "2026-12-03", money);
    expect([s.light, s.line, s.balance]).toEqual(["ok", "Este mes ya pagaste ✓ · próxima en enero", -500000]);
  });
  it("saldo positivo si me deben más de lo que debo", () => {
    const s = creditSummary([r({ member_id: "mili", creditor_id: "yo", amount_cents: 6000000 })], "yo", "2026-12-03", money);
    expect([s.show, s.balance, s.light, s.line]).toEqual([true, 6000000, "ok", "Te deben de cuotitas · este mes no pagás nada"]);
  });
  it("sin cuotitas pendientes, show es false", () => {
    expect(creditSummary([r({ paid: true })], "yo", "2026-12-03", money).show).toBe(false);
  });
});
