"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin, requireModerator } from "@/lib/auth/session";
import { catalogByKey, QUIET_KEY, TIME_OPTIONS } from "@/lib/notifications/catalog";
import { pushConfigured } from "@/lib/push/send";
import { sendBroadcast } from "@/lib/push/calendar-daily";
import { describeByKind, runDailyNotifications } from "@/lib/push/daily";
import { runCuotitaReminders } from "@/lib/push/cuotitas-alerts";
import { logCronRun } from "@/lib/push/cron-log";

export type NResult = { ok: boolean; error?: string; sent?: number };
type Kind = "weekly" | "birthday" | "birthday_week" | "event_new" | "rsvp_reminder" | "debtor" | "creditor" | "guest_debt";
const SEQUENCE: Kind[] = ["debtor", "creditor"];
const refresh = () => revalidatePath("/admin/notificaciones", "layout");

export async function addMessage(kind: Kind, title: string, body: string): Promise<NResult> {
  const { profile } = await requireModerator();
  if (!title.trim() || !body.trim()) return { ok: false, error: "Completá título y texto" };
  const supabase = await createClient();
  // En las secuencias (deudas), la nueva va al final.
  let position: number | null = null;
  if (SEQUENCE.includes(kind)) {
    const { data: last } = await supabase.from("notification_messages").select("position").eq("kind", kind).order("position", { ascending: false, nullsFirst: false }).limit(1).maybeSingle();
    position = (last?.position ?? 0) + 1;
  }
  const { error } = await supabase.from("notification_messages").insert({ kind, position, title: title.trim().slice(0, 80), body: body.trim().slice(0, 200), created_by: profile.id });
  if (error) return { ok: false, error: "No se pudo guardar (título hasta 80 caracteres, texto hasta 200)." };
  refresh();
  return { ok: true };
}

export async function updateMessage(id: string, title: string, body: string): Promise<NResult> {
  await requireModerator();
  if (!title.trim() || !body.trim()) return { ok: false, error: "Completá título y texto" };
  const supabase = await createClient();
  const { error } = await supabase.from("notification_messages").update({ title: title.trim().slice(0, 80), body: body.trim().slice(0, 200) }).eq("id", id);
  if (error) return { ok: false, error: "No se pudo guardar (título hasta 80 caracteres, texto hasta 200)." };
  refresh();
  return { ok: true };
}

/** Guarda interruptor, hora y reglas de un tipo (valida contra el catálogo). */
export async function saveSetting(key: string, enabled: boolean, time: string | null, params: Record<string, unknown>): Promise<NResult> {
  await requireModerator();
  const def = catalogByKey.get(key);
  if (!def && key !== QUIET_KEY) return { ok: false, error: "Tipo desconocido" };
  if (time !== null && !TIME_OPTIONS.includes(time)) return { ok: false, error: "Elegí una hora válida" };
  const clean: Record<string, unknown> = {};
  if (key === QUIET_KEY) {
    for (const k of ["desde", "hasta"]) if (TIME_OPTIONS.includes(String(params[k]))) clean[k] = params[k];
  }
  for (const p of def?.params ?? []) {
    const v = params[p.key];
    if (p.type === "number") {
      const n = Math.round(Number(v));
      if (!Number.isFinite(n) || n < p.min || n > p.max) return { ok: false, error: `${p.label}: entre ${p.min} y ${p.max}` };
      clean[p.key] = n;
    } else if (p.type === "steps") {
      const list = (Array.isArray(v) ? v : []).map(Number).filter((n) => p.options.includes(n));
      clean[p.key] = [...new Set(list)].sort((a, b) => b - a);
    } else if (p.type === "time" && TIME_OPTIONS.includes(String(v))) clean[p.key] = v;
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_notification_setting", {
    p_key: key, p_enabled: enabled, p_send_time: def?.trigger === "scheduled" ? time : null, p_params: clean,
  });
  if (error) return { ok: false, error: error.message.includes("set_notification_setting") ? "Falta correr la migración 0023 en Supabase." : error.message };
  refresh();
  return { ok: true };
}

export async function toggleMessage(id: string, active: boolean): Promise<NResult> {
  await requireModerator();
  const supabase = await createClient();
  await supabase.from("notification_messages").update({ active }).eq("id", id);
  refresh();
  return { ok: true };
}

export async function deleteMessage(id: string): Promise<NResult> {
  await requireModerator();
  const supabase = await createClient();
  await supabase.from("notification_messages").delete().eq("id", id);
  refresh();
  return { ok: true };
}

/** Envío manual inmediato a todas o a algunas integrantes activas. */
export async function broadcast(title: string, body: string, recipients: string[] | "all", url: string): Promise<NResult> {
  await requireModerator();
  if (!pushConfigured()) return { ok: false, error: "Faltan las claves de notificaciones en Vercel." };
  if (!title.trim() || !body.trim()) return { ok: false, error: "Completá título y texto" };
  const supabase = await createClient();
  // Admins siempre; moderadoras, solo si una admin les dio el permiso.
  const { data: allowed } = await supabase.rpc("can_broadcast");
  if (allowed !== true) return { ok: false, error: "No tenés permiso para enviar notificaciones. Pedíselo a una admin." };
  const { data: active } = await supabase.from("profiles").select("id").eq("status", "active");
  const ids = (active ?? []).map((a) => a.id as string).filter((id) => recipients === "all" || recipients.includes(id));
  if (ids.length === 0) return { ok: false, error: "Elegí al menos una destinataria" };
  const safeUrl = url.startsWith("/") ? url : "/";
  const sent = await sendBroadcast(ids, title.trim().slice(0, 80), body.trim().slice(0, 200), safeUrl);
  // Queda en la auditoría quién mandó qué.
  await supabase.rpc("log_broadcast", { p_title: title.trim(), p_body: body.trim(), p_recipients: ids.length, p_sent: sent });
  refresh();
  return { ok: true, sent };
}

/**
 * Corre ahora los recordatorios de deuda y de cuotitas (lo mismo que el cron de las 10:00). No duplica:
 * cada aviso se manda una sola vez por día aunque se corra varias veces.
 */
export async function runDebtRemindersNow(): Promise<NResult & { planned?: number }> {
  await requireAdmin();
  if (!pushConfigured()) return { ok: false, error: "Faltan las claves de notificaciones en Vercel." };
  try {
    const d = await runDailyNotifications();
    const q = await runCuotitaReminders();
    const r = { planned: d.planned + q.planned, sent: d.sent + q.sent };
    await logCronRun("manual", { ok: true, ...r, detail: [describeByKind(d.byKind), `Cuotitas ${q.sent}/${q.planned}`].filter(Boolean).join(" · ") });
    refresh();
    return { ok: true, sent: r.sent, planned: r.planned };
  } catch (e) {
    const detail = e instanceof Error ? e.message : "desconocido";
    await logCronRun("manual", { ok: false, detail });
    refresh();
    return { ok: false, error: `No se pudo correr: ${detail}` };
  }
}

/** La admin le da (o quita) a una moderadora el permiso de "Enviar ahora". Queda auditado. */
export async function setBroadcastPermission(memberId: string, allowed: boolean): Promise<NResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_moderator_permission", { p_member: memberId, p_can_broadcast: allowed });
  if (error) return { ok: false, error: error.message.includes("admin_set_moderator_permission") ? "Falta correr la migración 0026 en Supabase." : error.message };
  revalidatePath("/admin", "layout");
  return { ok: true };
}

