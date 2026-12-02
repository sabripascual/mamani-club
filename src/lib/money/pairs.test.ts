import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { byPerson, pairKeySource, pairs, type PendingTransfer } from "./pairs";

const t = (j: string, from: string, to: string, amount: number): PendingTransfer => ({ juntada_id: j, currency: "ARS", from_member: from, to_member: to, amount_cents: amount });
// Ejemplo de la historia: J1 le debo a Sabri 5.000, J2 20.000, J3 Sabri me debe 10.000. J4: Mili le debe a Sabri.
const list = [t("j1", "yo", "sabri", 500000), t("j2", "yo", "sabri", 2000000), t("j3", "sabri", "yo", 1000000), t("j4", "mili", "sabri", 2000000)];

describe("Debés y Te deben (sin compensar)", () => {
  it("una fila por persona con el total de todas las juntadas", () => {
    expect(byPerson(list, "yo", "owe").map((p) => [p.other, p.total, p.items.length])).toEqual([["sabri", 2500000, 2]]);
    expect(byPerson(list, "yo", "owed").map((p) => [p.other, p.total])).toEqual([["sabri", 1000000]]);
  });
  it("los decimales se suman sin redondeo", () => {
    expect(byPerson([t("a", "yo", "x", 333333), t("b", "yo", "x", 333334)], "yo", "owe")[0].total).toBe(666667);
  });
});

describe("Transferencias sugeridas (compensadas entre dos)", () => {
  it("una tarjeta por par con el neto y el desglose", () => {
    const p = pairs(list).find((x) => x.items.some((i) => i.from_member === "yo"))!;
    expect([p.payer, p.payee, p.net, p.items.length]).toEqual(["yo", "sabri", 1500000, 3]);
  });
  it("solo entre dos: no se compensan cadenas de tres", () => {
    const chain = pairs([t("j1", "yo", "mili", 100), t("j2", "mili", "sabri", 100), t("j3", "sabri", "yo", 100)]);
    expect(chain).toHaveLength(3);
    expect(chain.every((p) => p.net === 100)).toBe(true);
  });
  it("neto cero: sin quién paga", () => {
    const p = pairs([t("j1", "yo", "sabri", 1000000), t("j3", "sabri", "yo", 1000000)])[0];
    expect([p.net, p.payer, p.payee]).toEqual([0, null, null]);
  });
  it("la huella coincide con la de la base (md5 del mismo texto)", () => {
    const src = pairKeySource([t("j2", "b", "a", 5), t("j1", "a", "b", 7)]);
    expect(src).toBe("j1:a:b:7,j2:b:a:5");
    expect(createHash("md5").update(src).digest("hex")).toHaveLength(32);
  });
});
