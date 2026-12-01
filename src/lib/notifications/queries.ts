import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { eventStarted } from "@/lib/calendar/types";

export type InboxItem = { id: number; title: string; body: string; url: string; created_at: string; read_at: string | null };
export type PendingEvent = { id: string; title: string; starts_at: string; ends_at: string | null; all_day: boolean };

/**
 * Eventos que vienen y todavía no respondí (Voy, Tal vez o No voy). No cuentan los que ya
 * empezaron ni los que creé yo (a quien crea el evento se la anota sola).
 */
export const pendingRsvps = cache(async (me: string): Promise<PendingEvent[]> => {
  const supabase = await createClient();
  // Desde las 0 h de hoy: un evento de todo el día de hoy todavía se puede responder.
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const [{ data: events }, { data: mine }] = await Promise.all([
    supabase.from("events").select("id, title, starts_at, ends_at, all_day, created_by").eq("status", "active").gte("starts_at", since).neq("created_by", me).order("starts_at").limit(50),
    supabase.from("event_rsvps").select("event_id").eq("member_id", me),
  ]);
  const answered = new Set((mine ?? []).map((r) => r.event_id as string));
  const now = new Date();
  return (events ?? [])
    .map((e) => ({ id: e.id as string, title: e.title as string, starts_at: e.starts_at as string, ends_at: (e.ends_at as string | null) ?? null, all_day: !!e.all_day }))
    .filter((e) => !answered.has(e.id) && !eventStarted(e, now));
});

/** Cuántas cosas nuevas hay para la campanita: avisos sin leer + eventos sin responder. */
export async function bellCount(me: string) {
  const supabase = await createClient();
  const [{ count }, pending] = await Promise.all([
    supabase.from("member_notifications").select("id", { count: "exact", head: true }).eq("member_id", me).is("read_at", null),
    pendingRsvps(me),
  ]);
  return (count ?? 0) + pending.length;
}

/** Últimas notificaciones. `missing`: la tabla todavía no existe (falta correr la migración 0019). */
export async function listInbox(me: string, limit = 60): Promise<{ items: InboxItem[]; missing: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("member_notifications").select("id, title, body, url, created_at, read_at")
    .eq("member_id", me).order("created_at", { ascending: false }).limit(limit).returns<InboxItem[]>();
  if (error) console.error("[bandeja]", error.message);
  return { items: data ?? [], missing: !!error && /member_notifications|does not exist|schema cache/i.test(error.message) };
}
