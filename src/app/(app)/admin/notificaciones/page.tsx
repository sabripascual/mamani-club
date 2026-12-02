import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireModerator } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMembers } from "@/lib/expenses/queries";
import { displayName } from "@/lib/utils";
import { CATALOG, SECTIONS, resolveSetting, whenLabel, type SectionKey, type StoredSetting } from "@/lib/notifications/catalog";
import { quietHours } from "@/lib/notifications/settings";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { BroadcastForm, QuietForm, RunRemindersButton, SettingToggle } from "./panel-client";

export const metadata: Metadata = { title: "Notificaciones · MAMANÍ CLUB" };
export const dynamic = "force-dynamic";

const fmt = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "medium", timeStyle: "short" });
const JOB_LABEL: Record<string, string> = {
  reloj: "Reloj (cada 30 min)", diario: "Respaldo 10:00", manana: "Respaldo 8:00", recordatorios: "Respaldo GitHub", manual: "Manual",
};
const SECTION_TONE: Record<SectionKey, string> = {
  gastos: "bg-graphite/5", deudas: "bg-blush", cuotitas: "bg-powder", calendario: "bg-lime/50", cumples: "bg-rose/15", recuerdos: "bg-blush", admin: "bg-graphite/5",
};

export default async function NotificationsPanel({ searchParams }: { searchParams: Promise<{ seccion?: string }> }) {
  const { seccion } = await searchParams;
  const { profile } = await requireModerator();
  const isAdmin = profile.role === "admin";
  const { data: perm } = isAdmin ? { data: null } : await createAdminClient().from("moderator_permissions").select("can_broadcast").eq("member_id", profile.id).maybeSingle();
  const canSend = isAdmin || perm?.can_broadcast === true;
  // Lectura con la clave del servidor (el historial es solo de admins en la base): la página ya exigió admin o moderadora.
  const admin = createAdminClient();
  const [{ data: settings }, { data: messages }, { data: runs }, { count: devices }, log, members] = await Promise.all([
    admin.from("notification_settings").select("key, enabled, send_time, params"),
    admin.from("notification_messages").select("kind, active"),
    admin.from("cron_runs").select("id, job, ran_at, ok, planned, sent, detail").order("ran_at", { ascending: false }).limit(8),
    admin.from("push_subscriptions").select("id", { count: "exact", head: true }),
    isAdmin ? admin.from("notification_log").select("id, kind, member_id, title, body, created_at").order("created_at", { ascending: false }).limit(40) : Promise.resolve({ data: [] }),
    canSend ? getMembers() : Promise.resolve(null),
  ]);
  const stored = new Map(((settings ?? []) as StoredSetting[]).map((s) => [s.key, s]));
  const quiet = quietHours(stored);
  const count = (kind: string) => (messages ?? []).filter((m) => m.kind === kind && m.active).length;

  // ¿Anda el reloj? Late cada 30 minutos.
  const lastTick = stored.get("reloj")?.params?.ultimo as string | undefined;
  const minutesAgo = lastTick ? Math.round((Date.now() - new Date(lastTick).getTime()) / 60_000) : null;
  const clockOk = minutesAgo !== null && minutesAgo <= 75;
  const section = SECTIONS.find((s) => s.key === seccion)?.key;

  return (
    <>
      <h1 className="mb-1 font-display text-[1.8rem] font-semibold">Notificaciones</h1>
      <p className="mb-5 text-sm text-graphite/60">
        Todo lo que manda la app, por sección. Tocá una para cambiar su hora, sus reglas o sus frases. Hoy hay {devices ?? 0} {devices === 1 ? "dispositivo" : "dispositivos"} con notificaciones.
      </p>

      <div className={cn("mb-6 rounded-2xl p-3 text-sm", clockOk ? "bg-lime/50" : "bg-rose/20")}>
        {clockOk ? (
          <p>✓ El reloj está andando <span className="text-graphite/60">(última vuelta hace {minutesAgo} min)</span>.</p>
        ) : (
          <>
            <p className="font-semibold">{minutesAgo === null ? "El reloj todavía no dio ninguna vuelta." : `El reloj no anda hace ${Math.round(minutesAgo / 60)} h.`}</p>
            <p className="mt-1 text-graphite/70">Revisá el cron de Supabase (Integrations → Cron). Mientras tanto salen por los respaldos de Vercel (8:00 y 10:00).</p>
          </>
        )}
      </div>

      <nav aria-label="Secciones" className="-mx-5 mb-4 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        {[{ key: undefined, label: "Todas", emoji: "" }, ...SECTIONS.filter((s) => isAdmin || s.key !== "admin")].map((s) => (
          <Link key={s.key ?? "todas"} href={s.key ? `/admin/notificaciones?seccion=${s.key}` : "/admin/notificaciones"} scroll={false}
            className={cn("inline-flex h-9 shrink-0 items-center rounded-full px-3.5 text-sm font-semibold", section === s.key ? "bg-graphite text-cream" : "bg-white/70 text-graphite/70")}>
            {s.emoji && <span className="mr-1">{s.emoji}</span>}{s.label}
          </Link>
        ))}
      </nav>

      {/* Las moderadoras no ven las notificaciones de administración (solicitudes, contraseñas). */}
      {SECTIONS.filter((s) => (!section || s.key === section) && (isAdmin || s.key !== "admin")).map((s) => (
        <section key={s.key} className="mb-6">
          <h2 className="mb-2 px-1 text-xs font-bold tracking-[0.14em] text-graphite/50 uppercase">{s.emoji} {s.label}</h2>
          <ul className="flex flex-col gap-2">
            {CATALOG.filter((d) => d.section === s.key).map((d) => {
              const st = resolveSetting(d, stored.get(d.key));
              const n = d.messages ? count(d.messages.kind) : 0;
              const locked = d.adminOnly && !isAdmin;
              return (
                <li key={d.key} className={cn("flex items-center gap-3 rounded-2xl bg-white p-3", !st.enabled && "opacity-60")}>
                  <Link href={`/admin/notificaciones/${d.key}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <span className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-lg", SECTION_TONE[s.key])}>{d.emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{d.title}</span>
                      <span className="mt-1 flex flex-wrap gap-1">
                        <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", d.trigger === "scheduled" ? "bg-lime ring-1 ring-rose" : "bg-graphite/5 text-graphite/60")}>
                          {d.trigger === "scheduled" ? "⏰ " : "⚡ "}{whenLabel(d, st)}
                        </span>
                        {d.messages && (
                          <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", d.messages.mode === "random" ? "bg-blush text-rose-dark" : "bg-sky-100 text-sky-800")}>
                            {d.messages.mode === "random" ? `🎲 ${n} ${n === 1 ? "frase" : "frases"}` : `${n} en orden`}
                          </span>
                        )}
                      </span>
                    </span>
                  </Link>
                  {!locked && <SettingToggle settingKey={d.key} enabled={st.enabled} time={st.time} params={st.params} label={`Activar ${d.title}`} />}
                  <ChevronRight className="size-4 shrink-0 text-graphite/30" />
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <h2 className="mt-8 mb-2 font-display text-xl">No molestar</h2>
      <Card className="mb-8"><QuietForm enabled={quiet.enabled} desde={quiet.desde} hasta={quiet.hasta} /></Card>

      <h2 className="mb-2 font-display text-xl">Últimas corridas</h2>
      <Card className="mb-8">
        <ul className="flex flex-col gap-1.5 text-sm">
          {(runs ?? []).length === 0 && <li className="text-graphite/55">Todavía no hay corridas registradas.</li>}
          {(runs ?? []).map((r) => (
            <li key={r.id} className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="font-semibold">{JOB_LABEL[r.job as string] ?? r.job}</span>
                <span className="block text-xs break-words text-graphite/55">{fmt.format(new Date(r.ran_at))}{r.detail ? ` · ${r.detail}` : ""}</span>
              </span>
              <span className={r.ok ? "shrink-0 text-graphite/70" : "shrink-0 font-semibold text-rose-dark"}>{r.ok ? `${r.sent}/${r.planned}` : "Falló"}</span>
            </li>
          ))}
        </ul>
        {isAdmin && <div className="mt-4"><RunRemindersButton /></div>}
      </Card>

      {canSend && members && (
        <>
          <h2 className="mb-2 font-display text-xl">Enviar ahora</h2>
          <Card className="mb-8"><BroadcastForm members={members.members.filter((m) => m.status === "active").map((m) => ({ id: m.id, name: displayName(m) }))} /></Card>
        </>
      )}
      {!canSend && (
        <p className="mb-8 rounded-2xl bg-white/60 p-4 text-sm text-graphite/60">“Enviar ahora” está disponible si una admin te da el permiso.</p>
      )}

      {isAdmin && members && (
        <>

          <h2 className="mb-2 font-display text-xl">Historial</h2>
          {(log.data ?? []).length === 0 ? (
            <p className="rounded-2xl bg-white/50 p-4 text-sm text-graphite/60">Todavía no se envió nada.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {(log.data ?? []).map((l) => (
                <li key={l.id} className="rounded-2xl bg-white/60 p-3 text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <strong>{members.byId.get(l.member_id) ? displayName(members.byId.get(l.member_id)!) : "—"}</strong>
                    <time className="text-xs text-graphite/50">{fmt.format(new Date(l.created_at))}</time>
                  </div>
                  <p className="mt-1 font-semibold">{l.title}</p>
                  <p className="text-graphite/70">{l.body}</p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
