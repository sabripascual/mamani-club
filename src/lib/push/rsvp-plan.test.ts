import { describe, expect, it } from "vitest";
import { dueStep, planRsvpReminders, rsvpSchedule, type RsvpEvent } from "./rsvp-plan";

const pool = Array.from({ length: 17 }, (_, i) => ({ id: `m${i}`, title: `Frase ${i}`, body: "{evento} · {fecha}" }));
// Evento el sábado 2026-12-26 a las 20:30 (AR), creado el 2026-11-20 a las 15:00 (AR).
const ev: RsvpEvent = { id: "e", title: "Asado", starts_at: "2026-12-26T23:30:00Z", all_day: false, created_at: "2026-11-20T18:00:00Z", created_by: "ana", when: "sábado 26" };
const at = (iso: string) => new Date(iso);
const plan = (o: Partial<Parameters<typeof planRsvpReminders>[0]> = {}) =>
  planRsvpReminders({ events: [ev], members: ["ana", "bea", "caro"], answered: new Set(), sent: [], lastTitle: new Map(), pool, now: at("2026-11-21T06:30:00Z"), rand: () => 0, ...o });

describe("calendario de recordatorios", () => {
  it("12 h después de creado, y 21, 14, 7, 3, 1 días antes y el día, a las 10", () => {
    expect(rsvpSchedule(ev).map(([s, d]) => [s, d.toISOString()])).toEqual([
      [1, "2026-11-21T06:00:00.000Z"],
      [79, "2026-12-05T13:00:00.000Z"], [86, "2026-12-12T13:00:00.000Z"], [93, "2026-12-19T13:00:00.000Z"],
      [97, "2026-12-23T13:00:00.000Z"], [99, "2026-12-25T13:00:00.000Z"], [100, "2026-12-26T13:00:00.000Z"],
    ]);
  });
  it("depende de la fecha de creación: si se creó con 5 días, no hay 21/14/7", () => {
    const late = { ...ev, created_at: "2026-12-21T12:00:00Z" };
    expect(rsvpSchedule(late).map(([s]) => s)).toEqual([1, 97, 99, 100]);
  });
  it("antes de las 12 h no hay nada; después, toca el primero", () => {
    expect(dueStep(ev, at("2026-11-21T05:00:00Z"))).toBeNull();
    expect(dueStep(ev, at("2026-11-21T06:30:00Z"))).toBe(1);
    expect(dueStep(ev, at("2026-12-19T14:00:00Z"))).toBe(93);
  });
  it("cuando el evento empezó, se corta", () => {
    expect(dueStep(ev, at("2026-12-26T23:31:00Z"))).toBeNull();
    expect(dueStep(ev, at("2026-12-26T14:00:00Z"))).toBe(100); // el día, antes de la hora
  });
});

describe("a quién se le manda", () => {
  it("a quien no respondió, ni a quien creó el evento", () => {
    const r = plan({ answered: new Set(["e|bea"]) });
    expect(r.map((x) => x.member_id)).toEqual(["caro"]);
    expect(r[0]).toMatchObject({ step: 1, url: "/calendario/e", body: "Asado · sábado 26" });
  });
  it("no repite un paso ya mandado ni manda dos el mismo día", () => {
    expect(plan({ sent: [{ member_id: "bea", ref_id: "e", step: 1, sent_on: "2026-11-20" }] }).map((x) => x.member_id)).toEqual(["caro"]);
    expect(plan({ now: at("2026-12-05T14:00:00Z"), sent: [{ member_id: "bea", ref_id: "e", step: 1, sent_on: "2026-12-05" }] })
      .map((x) => x.member_id)).toEqual(["caro"]);
  });
  it("si se perdió un paso, manda el más reciente (no los viejos)", () => {
    const r = plan({ now: at("2026-12-23T14:00:00Z"), sent: [{ member_id: "bea", ref_id: "e", step: 1, sent_on: "2026-11-21" }] });
    expect(r.every((x) => x.step === 97)).toBe(true);
  });
  it("frase al azar sin repetir la anterior de cada una", () => {
    const r = plan({ lastTitle: new Map([["bea", "Frase 0"]]) });
    expect(r.find((x) => x.member_id === "bea")!.title).not.toBe("Frase 0");
    expect(r.find((x) => x.member_id === "caro")!.title).toBe("Frase 0");
  });
});

describe("reglas del panel", () => {
  it("horas, días y hora configurables", () => {
    const cfg = { hours: 2, days: [7, 1], time: "18:30" };
    expect(rsvpSchedule(ev, cfg).map(([s, d]) => [s, d.toISOString()])).toEqual([
      [1, "2026-11-20T20:00:00.000Z"], [93, "2026-12-19T21:30:00.000Z"], [99, "2026-12-25T21:30:00.000Z"],
    ]);
  });
});

