import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { planRsvpReminders, type RsvpConfig, type RsvpEvent, type RsvpSent } from "./rsvp-plan";
import type { Msg } from "./calendar-plan";
import { sendToMember } from "./send";

const AR = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
const DAY = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", weekday: "long", day: "numeric", month: "long" });
const TIME = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hour12: false });
type Sub = { id: string; member_id: string; endpoint: string; p256dh: string; auth: string };

/** Recordatorios para confirmar eventos (corre con el reloj; no duplica). */
export async function runRsvpReminders(now = new Date(), config?: RsvpConfig) {
  const admin = createAdminClient();
  const since = new Date(now.getTime() - 24 * 3600_000).toISOString();
  const [{ data: events }, { data: people }, { data: pool }] = await Promise.all([
    admin.from("events").select("id, title, starts_at, all_day, created_at, created_by").eq("status", "active").gte("starts_at", since),
    admin.from("profiles").select("id").eq("status", "active"),
    admin.from("notification_messages").select("id, title, body").eq("kind", "rsvp_reminder").eq("active", true),
  ]);
  const evs = (events ?? []) as Omit<RsvpEvent, "when">[];
  if (evs.length === 0 || !pool?.length) return { planned: 0, sent: 0 };
  const ids = evs.map((e) => e.id);
  const [{ data: rsvps }, { data: log }, { data: recent }] = await Promise.all([
    admin.from("event_rsvps").select("event_id, member_id").in("event_id", ids),
    admin.from("notification_log").select("member_id, ref_id, step, sent_on").eq("kind", "rsvp_reminder").in("ref_id", ids),
    admin.from("notification_log").select("member_id, title").eq("kind", "rsvp_reminder").order("created_at", { ascending: false }).limit(1000),
  ]);
  const lastTitle = new Map<string, string>();
  for (const r of recent ?? []) if (!lastTitle.has(r.member_id as string)) lastTitle.set(r.member_id as string, r.title as string);

  const plan = planRsvpReminders({
    events: evs.map((e) => ({
      ...e,
      when: `${DAY.format(new Date(e.starts_at))}${e.all_day ? "" : `, ${TIME.format(new Date(e.starts_at))} h`}`,
    })),
    members: (people ?? []).map((p) => p.id as string),
    answered: new Set((rsvps ?? []).map((r) => `${r.event_id}|${r.member_id}`)),
    sent: (log ?? []) as RsvpSent[],
    // El título guardado ya tiene el nombre del evento reemplazado; las frases no lo usan.
    lastTitle,
    pool: pool as Msg[],
    now,
    config,
  });
  if (plan.length === 0) return { planned: 0, sent: 0 };

  const { data: subs } = await admin.from("push_subscriptions").select("id, member_id, endpoint, p256dh, auth").in("member_id", [...new Set(plan.map((p) => p.member_id))]);
  const byMember = new Map<string, Sub[]>();
  for (const s of (subs ?? []) as Sub[]) byMember.set(s.member_id, [...(byMember.get(s.member_id) ?? []), s]);
  const today = AR.format(now);
  let sent = 0;
  let attempted = 0;
  for (const p of plan) {
    const mine = byMember.get(p.member_id);
    if (!mine?.length) continue; // sin notificaciones activadas: no cuenta
    // Uno por día por evento e integrante (índice único): si el cron corre dos veces, no duplica.
    const { data: row, error } = await admin.from("notification_log")
      .insert({ kind: "rsvp_reminder", member_id: p.member_id, ref_id: p.ref_id, step: p.step, sent_on: today, title: p.title, body: p.body })
      .select("id").single();
    if (error || !row) continue; // ya se mandó hoy
    attempted++;
    const n = await sendToMember(p.member_id, { title: p.title, body: p.body, url: p.url, tag: p.tag }, mine);
    if (n === 0) await admin.from("notification_log").delete().eq("id", row.id);
    else { await admin.from("notification_log").update({ devices: n }).eq("id", row.id); sent++; }
  }
  return { planned: attempted, sent };
}
