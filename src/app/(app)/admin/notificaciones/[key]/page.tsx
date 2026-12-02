import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireModerator } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { catalogByKey, resolveSetting, SECTIONS, whenLabel, type StoredSetting } from "@/lib/notifications/catalog";
import { Card } from "@/components/ui/card";
import { MessagePool, SettingForm } from "../panel-client";

export const metadata: Metadata = { title: "Notificación · MAMANÍ CLUB" };
export const dynamic = "force-dynamic";

const EXAMPLES: Record<string, [string, string]> = {
  debtor: ["Ej: ¡Pagá, rata!", "Ej: Te esperamos en {juntada} · {monto}"],
  creditor: ["Ej: Te siguen debiendo", "Ej: {detalle} · te deben {monto}"],
  guest_debt: ["Ej: {invitada} sigue en deuda 🐀", "Ej: Le debe {monto} a {acreedora} por {juntada}."],
  event_new: ["Ej: Se armó la juntada reinas 🍸", "Ej: {evento} · {fecha}"],
  rsvp_reminder: ["Ej: Vas o no vas, mamita?", "Ej: {evento} · {fecha}. Tocá para confirmar."],
  birthday: ["Ej: ¡Feliz cumple!", "Ej: {nombre} cumple años hoy, saluden a la perrita!"],
  birthday_week: ["Ej: ¡La semana que viene cumple {nombre}!", "Ej: Vayan pensando el regalo 🎁"],
  weekly: ["Ej: ¡Arrancó la semana, perritas!", "Ej: ¿Qué hacemos el finde?"],
};

export default async function NotificationDetail({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const def = catalogByKey.get(key);
  if (!def) notFound();
  const { profile } = await requireModerator();
  // Las notificaciones de administración no las ven las moderadoras.
  if (def.section === "admin" && profile.role !== "admin") notFound();
  const locked = def.adminOnly && profile.role !== "admin";
  const admin = createAdminClient();
  const [{ data: stored }, { data: messages }] = await Promise.all([
    admin.from("notification_settings").select("key, enabled, send_time, params").eq("key", key).maybeSingle(),
    def.messages
      ? admin.from("notification_messages").select("id, title, body, active, position").eq("kind", def.messages.kind)
          .order("position", { ascending: true, nullsFirst: false }).order("created_at")
      : Promise.resolve({ data: [] }),
  ]);
  const s = resolveSetting(def, (stored as StoredSetting | null) ?? undefined);
  const section = SECTIONS.find((x) => x.key === def.section)!;

  return (
    <>
      <Link href={`/admin/notificaciones?seccion=${def.section}`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-graphite/60 hover:text-graphite">
        <ArrowLeft className="size-4" /> {section.emoji} {section.label}
      </Link>
      <h1 className="font-display text-[1.8rem] leading-tight font-semibold">{def.title} {def.emoji}</h1>
      <p className="mt-1 mb-5 text-sm text-graphite/60">{def.trigger === "scheduled" ? "⏰ " : "⚡ "}{whenLabel(def, s)}</p>

      <Card className="mb-6">
        <p className="mb-1 text-sm font-semibold text-graphite/80">Reglas</p>
        <p className="text-sm leading-relaxed text-graphite/70">{def.rules}</p>
      </Card>

      {locked ? (
        <p className="mb-6 rounded-2xl bg-graphite/5 p-4 text-sm text-graphite/60">Esta notificación la administra una admin.</p>
      ) : (
        <Card className="mb-6">
          <SettingForm settingKey={def.key} scheduled={def.trigger === "scheduled"} enabled={s.enabled} time={s.time} params={s.params} defs={def.params ?? []} />
        </Card>
      )}

      {def.messages && (
        <>
          <h2 className="mb-2 font-display text-xl">{def.messages.mode === "random" ? "Frases al azar" : "Mensajes en orden"}</h2>
          <Card className="mb-8">
            <MessagePool
              kind={def.messages.kind as Parameters<typeof MessagePool>[0]["kind"]}
              mode={def.messages.mode}
              messages={(messages ?? []) as { id: string; title: string; body: string; active: boolean }[]}
              vars={def.messages.vars}
              hint={def.messages.mode === "random"
                ? "Sale una al azar entre las activas, sin repetir la anterior. Pausá las que no quieras usar."
                : "Sale una por día en este orden; la última se repite hasta que se salde. Pausar una la saltea."}
              placeholderTitle={EXAMPLES[def.messages.kind]?.[0] ?? "Título"}
              placeholderBody={EXAMPLES[def.messages.kind]?.[1] ?? "Texto"}
            />
          </Card>
        </>
      )}
    </>
  );
}
