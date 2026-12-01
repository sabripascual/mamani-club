import { describe, expect, it } from "vitest";
import { guestKey, guestShareMessage, guestTransfers, whatsappUrl } from "./guest-share";

const l = (creditorId: string, cents: number, paid = false, alias: string | null = `${creditorId}.mp`) =>
  ({ creditorId, creditorName: creditorId === "s" ? "Sabri" : "Mili", alias, cents, paid });

describe("deudas de una invitada", () => {
  it("suma en una línea las deudas con la misma acreedora y el total es la suma", () => {
    const r = guestTransfers([l("s", 80000), l("m", 960000), l("s", 960000)]);
    expect(r.transfers.map((t) => [t.creditorName, t.cents])).toEqual([["Sabri", 1040000], ["Mili", 960000]]);
    expect(r.total).toBe(2000000);
  });
  it("lo ya marcado como Pagado no aparece ni suma", () => {
    const r = guestTransfers([l("s", 80000, true), l("m", 960000)]);
    expect(r.transfers.map((t) => t.creditorName)).toEqual(["Mili"]);
    expect(r.total).toBe(960000);
  });
  it("sin pendientes, no hay transferencias", () => {
    expect(guestTransfers([l("s", 80000, true)])).toEqual({ total: 0, transfers: [] });
  });
  it("la misma invitada aunque cambien mayúsculas o espacios", () => {
    expect(guestKey("b", " Yani ")).toBe(guestKey("b", "yani"));
  });
});

describe("mensaje de WhatsApp", () => {
  it("tiene nombre, juntada, fecha, total y una línea por acreedora con su alias", () => {
    const { total, transfers } = guestTransfers([l("m", 960000), l("s", 1040000)]);
    const msg = guestShareMessage({ guestName: "Yani", juntadaTitle: "Semi Cañas", dateLabel: "29 nov 2026", currency: "ARS", total, transfers });
    expect(msg.startsWith("¡Hola Yani! 💖 Te pasamos lo tuyo de Semi Cañas (29 nov 2026). En total es $20.000 y tenés que transferir:")).toBe(true);
    expect(msg).toContain("• $10.400 a Sabri al alias s.mp");
    expect(msg).toContain("• $9.600 a Mili al alias m.mp");
    expect(msg.endsWith("Graciasss, reina!")).toBe(true);
    expect(whatsappUrl(msg)).toMatch(/^https:\/\/wa\.me\/\?text=/);
  });
  it("si la acreedora no cargó alias, lo avisa", () => {
    const { total, transfers } = guestTransfers([l("m", 100, false, null)]);
    expect(guestShareMessage({ guestName: "Yani", juntadaTitle: "X", dateLabel: "hoy", currency: "ARS", total, transfers })).toContain("a Mili (pedile el alias)");
  });
});
