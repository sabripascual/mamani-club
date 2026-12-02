/**
 * Recordatorios para confirmar asistencia a un evento ("Sin responder").
 * Función pura: decide a quién recordarle qué, sin tocar la base.
 *
 * Calendario de cada evento (siempre según cuándo se creó):
 *  1. 12 h después de creado.
 *  2-7. 21, 14, 7, 3 y 1 días antes, y el día del evento, a las 10:00 (hora argentina).
 * Un paso que caería antes del primero (evento creado con poca anticipación) no se manda.
 * Se manda solo el paso más reciente que ya venció (si se perdió uno, no se manda tarde)
 * y como mucho uno por día. Se corta cuando la integrante responde o el evento empezó.
 */
import { eventStarted } from "@/lib/calendar/types";
import { pickNoRepeat, type Msg } from "./calendar-plan";

export type RsvpEvent = { id: string; title: string; starts_at: string; all_day: boolean; created_at: string; created_by: string | null; when: string };
export type RsvpSent = { member_id: string; ref_id: string; step: number; sent_on: string };
export type RsvpPlanned = { member_id: string; ref_id: string; step: number; title: string; body: string; url: string; tag: string };

const AR = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
const HOUR = 3600_000;

/** Reglas editables desde el panel. */
export type RsvpConfig = { hours: number; days: number[]; time: string };
export const RSVP_DEFAULT: RsvpConfig = { hours: 12, days: [21, 14, 7, 3, 1, 0], time: "10:00" };
/** Número de paso estable: 1 = el primero; N días antes = 100 − N (crece a medida que se acerca). */
export const stepForDays = (n: number) => 100 - n;

function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Momentos de cada paso de un evento: [paso, cuándo vence]. */
export function rsvpSchedule(e: Pick<RsvpEvent, "starts_at" | "created_at">, cfg: RsvpConfig = RSVP_DEFAULT): [number, Date][] {
  const first = new Date(new Date(e.created_at).getTime() + cfg.hours * HOUR);
  const eventDay = AR.format(new Date(e.starts_at));
  const out: [number, Date][] = [[1, first]];
  for (const n of [...new Set(cfg.days)].sort((a, b) => b - a)) {
    const at = new Date(`${addDays(eventDay, -n)}T${cfg.time}:00-03:00`);
    if (at > first) out.push([stepForDays(n), at]);
  }
  return out;
}

/** El paso que toca ahora (el más reciente ya vencido), o null. */
export function dueStep(e: RsvpEvent, now: Date, cfg: RsvpConfig = RSVP_DEFAULT) {
  if (eventStarted(e, now)) return null;
  const due = rsvpSchedule(e, cfg).filter(([, at]) => at <= now);
  return due.length ? due[due.length - 1][0] : null;
}

const fill = (s: string, e: RsvpEvent) => s.replaceAll("{evento}", e.title).replaceAll("{fecha}", e.when);

export function planRsvpReminders(p: {
  events: RsvpEvent[];
  members: string[];
  /** "evento|integrante" de quienes ya respondieron. */
  answered: Set<string>;
  sent: RsvpSent[];
  /** Último título que le llegó a cada integrante (para no repetir dos veces seguidas). */
  lastTitle: Map<string, string>;
  pool: Msg[];
  now: Date;
  rand?: () => number;
  config?: RsvpConfig;
}): RsvpPlanned[] {
  const today = AR.format(p.now);
  const out: RsvpPlanned[] = [];
  if (p.pool.length === 0) return out;
  const last = new Map(p.lastTitle);
  for (const e of p.events) {
    const step = dueStep(e, p.now, p.config);
    if (step === null) continue;
    for (const m of p.members) {
      if (m === e.created_by || p.answered.has(`${e.id}|${m}`)) continue;
      const mine = p.sent.filter((s) => s.member_id === m && s.ref_id === e.id);
      if (mine.some((s) => s.step >= step || s.sent_on === today)) continue;
      const lastMsg = p.pool.find((x) => x.title === last.get(m));
      const msg = pickNoRepeat(p.pool, lastMsg?.id ?? null, p.rand)!;
      last.set(m, msg.title);
      out.push({ member_id: m, ref_id: e.id, step, title: fill(msg.title, e), body: fill(msg.body, e), url: `/calendario/${e.id}`, tag: `confirmar-${e.id}` });
    }
  }
  return out;
}
