import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { CATALOG, resolveSetting } from "@/lib/notifications/catalog";
import { loadStoredSettings, quietHours } from "@/lib/notifications/settings";
import { runDailyNotifications } from "./daily";
import { runCuotitaReminders } from "./cuotitas-alerts";
import { runEventEve, runMorning } from "./calendar-daily";
import { runRsvpReminders } from "./rsvp-alerts";
import { RSVP_DEFAULT } from "./rsvp-plan";

const AR_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
const AR_HM = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hour12: false });
const mins = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
/** Si el reloj se atrasó, todavía se manda hasta 3 h después de la hora elegida (nunca de madrugada por atraso). */
const CATCH_UP_MIN = 180;

type Result = { planned: number; sent: number };
const JOBS: Record<string, (today: string) => Promise<Result>> = {
  deudora: (t) => runDailyNotifications(t, ["debtor"]),
  acreedora: (t) => runDailyNotifications(t, ["creditor"]),
  invitada_debe: (t) => runDailyNotifications(t, ["guest_debt"]),
  cuotita_deudora: (t) => runCuotitaReminders(t, ["cuotita"]),
  cuotita_cobra: (t) => runCuotitaReminders(t, ["cuotita_cobro"]),
  evento_manana: (t) => runEventEve(t),
  evento_hoy: (t) => runMorning(t, ["event"]),
  cumple_semana: (t) => runMorning(t, ["birthday_week"]),
  cumple_hoy: (t) => runMorning(t, ["birthday"]),
  frase_lunes: (t) => runMorning(t, ["weekly"]),
};

/** ¿`hm` cae en el horario de no molestar (que puede cruzar la medianoche)? */
export function inQuiet(hm: string, desde: string, hasta: string) {
  const m = mins(hm), a = mins(desde), b = mins(hasta);
  return a <= b ? m >= a && m < b : m >= a || m < b;
}

/** ¿Ya es la hora (y no pasaron más de 3 h)? */
export function isDue(hm: string, time: string) {
  const d = mins(hm) - mins(time);
  return d >= 0 && d < CATCH_UP_MIN;
}

/**
 * El reloj: corre cada 30 minutos (cron de Supabase) y manda cada tipo programado a su
 * hora, una sola vez por día. También los recordatorios para confirmar (fuera del
 * horario de no molestar). Se puede llamar de más: nunca duplica.
 */
export async function runScheduler(now = new Date()) {
  const admin = createAdminClient();
  const today = AR_DAY.format(now);
  const hm = AR_HM.format(now);
  const stored = await loadStoredSettings();
  const done: { job: string; planned: number; sent: number; error?: string }[] = [];
  // Vercel corta a los 60 s: si ya pasaron 35, lo que falta queda para la próxima vuelta (en 30 min).
  const started = Date.now();
  const hasTime = () => Date.now() - started < 35_000;

  for (const def of CATALOG) {
    const run = JOBS[def.key];
    if (!run) continue;
    const s = resolveSetting(def, stored.get(def.key));
    if (!s.enabled || !s.time || !isDue(hm, s.time)) continue;
    if (!hasTime()) break;
    // Reservar el tipo del día: si otra corrida ya lo tomó, no se repite.
    const { error: claim } = await admin.from("notification_job_runs").insert({ job: def.key, day: today });
    if (claim && claim.code === "23505") continue;
    // Si la tabla todavía no existe (falta la migración) se manda igual: el registro de envíos evita duplicados del día.
    try {
      const r = await run(today);
      done.push({ job: def.key, ...r });
    } catch (e) {
      if (!claim) await admin.from("notification_job_runs").delete().eq("job", def.key).eq("day", today);
      done.push({ job: def.key, planned: 0, sent: 0, error: e instanceof Error ? e.message : "desconocido" });
    }
  }

  // Confirmar asistencia: se revisa en cada corrida (salvo de noche).
  const conf = resolveSetting(CATALOG.find((d) => d.key === "confirmar")!, stored.get("confirmar"));
  const quiet = quietHours(stored);
  if (conf.enabled && hasTime() && !(quiet.enabled && inQuiet(hm, quiet.desde, quiet.hasta))) {
    try {
      const r = await runRsvpReminders(now, {
        hours: Number(conf.params.horas) || RSVP_DEFAULT.hours,
        days: Array.isArray(conf.params.dias) ? (conf.params.dias as number[]) : RSVP_DEFAULT.days,
        time: conf.time ?? RSVP_DEFAULT.time,
      });
      if (r.planned) done.push({ job: "confirmar", ...r });
    } catch (e) {
      done.push({ job: "confirmar", planned: 0, sent: 0, error: e instanceof Error ? e.message : "desconocido" });
    }
  }

  // Latido: para que el panel muestre que el reloj está andando.
  await admin.from("notification_settings").upsert({ key: "reloj", enabled: true, params: { ultimo: now.toISOString() }, updated_at: now.toISOString() });
  return { at: hm, done };
}
