import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { catalogByKey, QUIET_DEFAULT, QUIET_KEY, resolveSetting, type ResolvedSetting, type StoredSetting } from "./catalog";

/** Ajustes guardados (o vacío si la tabla todavía no existe: se usan los del catálogo). */
export async function loadStoredSettings(): Promise<Map<string, StoredSetting>> {
  const { data, error } = await createAdminClient().from("notification_settings").select("key, enabled, send_time, params");
  if (error) return new Map();
  return new Map(((data ?? []) as StoredSetting[]).map((s) => [s.key, s]));
}

export async function getSetting(key: string, stored?: Map<string, StoredSetting>): Promise<ResolvedSetting> {
  const def = catalogByKey.get(key);
  const map = stored ?? (await loadStoredSettings());
  if (!def) return { enabled: map.get(key)?.enabled ?? true, time: null, params: map.get(key)?.params ?? {} };
  return resolveSetting(def, map.get(key));
}

/** ¿Está activado este tipo de notificación? (si no se puede leer, sí). */
export async function notificationEnabled(key: string) {
  try {
    return (await getSetting(key)).enabled;
  } catch {
    return true;
  }
}

/** Horario de "no molestar" ({ desde, hasta } en HH:MM, hora argentina). */
export function quietHours(stored: Map<string, StoredSetting>) {
  const p = stored.get(QUIET_KEY);
  const enabled = p?.enabled ?? true;
  return { enabled, desde: (p?.params?.desde as string) ?? QUIET_DEFAULT.desde, hasta: (p?.params?.hasta as string) ?? QUIET_DEFAULT.hasta };
}

/** Frases activas de un tipo, en orden de posición (las de secuencia) o de creación. */
export async function loadMessages(kind: string) {
  const { data } = await createAdminClient().from("notification_messages").select("id, title, body, position, last_sent_at")
    .eq("kind", kind).eq("active", true).order("position", { ascending: true, nullsFirst: false }).order("created_at");
  return (data ?? []) as { id: string; title: string; body: string; position: number | null; last_sent_at: string | null }[];
}
