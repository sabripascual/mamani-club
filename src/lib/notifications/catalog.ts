/**
 * Catálogo de todas las notificaciones de la app: sección, cuándo salen, reglas y frases.
 * Lo usan el reloj (qué mandar y a qué hora) y el panel de admin/moderadoras.
 * Los ajustes guardados en `notification_settings` pisan los valores por defecto de acá.
 */

export type SectionKey = "gastos" | "deudas" | "cuotitas" | "calendario" | "cumples" | "recuerdos" | "admin";
export const SECTIONS: { key: SectionKey; label: string; emoji: string }[] = [
  { key: "gastos", label: "Gastos y juntadas", emoji: "💸" },
  { key: "deudas", label: "Deudas", emoji: "🐀" },
  { key: "cuotitas", label: "Cuotitas", emoji: "💳" },
  { key: "calendario", label: "Calendario", emoji: "📅" },
  { key: "cumples", label: "Cumples y frases", emoji: "🎂" },
  { key: "recuerdos", label: "Memories", emoji: "📸" },
  { key: "admin", label: "Admin", emoji: "🛠️" },
];

/** Tipo de frases que usa: al azar (sin repetir la anterior) o en orden (una por paso). */
export type MessageMode = "random" | "sequence";
export type ParamDef =
  | { key: string; label: string; type: "number"; min: number; max: number; suffix: string; default: number }
  | { key: string; label: string; type: "steps"; options: number[]; default: number[] }
  | { key: string; label: string; type: "time"; default: string };

export type NotificationDef = {
  key: string;
  section: SectionKey;
  title: string;
  emoji: string;
  /** "scheduled": sale a una hora del día (la elige el panel). "instant": cuando pasa algo. */
  trigger: "scheduled" | "instant";
  /** Hora por defecto (solo programadas). */
  defaultTime?: string;
  /** Texto corto para la tarjeta: cuándo sale. */
  when: string;
  /** A quién le llega y cuándo se corta, en criollo. */
  rules: string;
  /** Tipo de frases editables en `notification_messages` (si tiene). */
  messages?: { kind: string; mode: MessageMode; vars: string[] };
  params?: ParamDef[];
  /** Solo admins (las moderadoras lo ven pero no lo tocan). */
  adminOnly?: boolean;
};

export const CATALOG: NotificationDef[] = [
  // --- Gastos y juntadas (al instante) ---
  { key: "juntada_creada", section: "gastos", title: "Juntada creada", emoji: "🎉", trigger: "instant", when: "Al crearla",
    rules: "A las asistentes, menos a quien la creó. Solo si se crea sin gastos." },
  { key: "gasto_cargado", section: "gastos", title: "Gasto cargado", emoji: "🧾", trigger: "instant", when: "Al instante",
    rules: "A cada participante (menos a quien lo cargó), con su parte y lo que debe en la juntada. A la responsable de una invitada, lo que debe su invitada. Al editar, solo a las nuevas." },
  { key: "gasto_a_tu_nombre", section: "gastos", title: "Cargaron un gasto a tu nombre", emoji: "🙋", trigger: "instant", when: "Al instante",
    rules: "A quien figura como que pagó, si lo cargó otra persona: para que lo revise y elija su alias." },
  { key: "termine_de_cargar", section: "gastos", title: "Terminé de cargar", emoji: "✅", trigger: "instant", when: "Al tocar el botón",
    rules: "A todas las de la juntada menos a quien cargó: total y cuánto debe cada una." },
  { key: "te_sumaron", section: "gastos", title: "Te sumaron a la juntada", emoji: "➕", trigger: "instant", when: "Al instante",
    rules: "A quienes se sumaron con “+ Sumar” (no a quien las sumó)." },
  { key: "te_pagaron", section: "gastos", title: "¡Te pagaron, perrita!", emoji: "🤑", trigger: "instant", when: "Al marcar Pagado",
    rules: "A quien cobra, si el Pagado lo marcó quien transfirió. También cuando una invitada paga (a quien pagó el gasto)." },
  { key: "pago_confirmado", section: "gastos", title: "¡Pago confirmado!", emoji: "👌", trigger: "instant", when: "Al marcar Pagado",
    rules: "A quien transfirió, si el Pagado lo marcó quien cobra." },

  // --- Deudas (programadas) ---
  { key: "deudora", section: "deudas", title: "Recordatorio a la deudora", emoji: "🐀", trigger: "scheduled", defaultTime: "10:00", when: "Todos los días",
    rules: "Una por juntada en la que debe, desde el día siguiente a crear la juntada. Avanza un mensaje por día y el último se repite hasta que pague. Se corta al saldar.",
    messages: { kind: "debtor", mode: "sequence", vars: ["{juntada}", "{monto}"] } },
  { key: "acreedora", section: "deudas", title: "Aviso a quien cobra", emoji: "💰", trigger: "scheduled", defaultTime: "10:00", when: "Cada {cada} días",
    rules: "Un solo aviso con el total que le deben de todas las juntadas. El último mensaje se repite; si cobra todo, la secuencia vuelve a empezar.",
    messages: { kind: "creditor", mode: "sequence", vars: ["{detalle}", "{monto}"] },
    params: [{ key: "cada", label: "Cada cuántos días", type: "number", min: 1, max: 7, suffix: "días", default: 2 }] },
  { key: "invitada_debe", section: "deudas", title: "Tu invitada sigue debiendo", emoji: "👯", trigger: "scheduled", defaultTime: "10:00", when: "Cada {cada} días",
    rules: "A la responsable de la invitada, desde el día siguiente a cargar el gasto. Uno por gasto impago; se corta cuando se marca que pagó.",
    messages: { kind: "guest_debt", mode: "random", vars: ["{invitada}", "{monto}", "{acreedora}", "{juntada}"] },
    params: [{ key: "cada", label: "Cada cuántos días", type: "number", min: 1, max: 7, suffix: "días", default: 2 }] },

  // --- Cuotitas ---
  { key: "cuotita_nueva", section: "cuotitas", title: "¡Nueva cuotita!", emoji: "💳", trigger: "instant", when: "Al crearla",
    rules: "A cada deudora: cuántas cuotas le tocan, de cuánto y desde qué mes. Si es préstamo: “Mamaní te banca 💸”." },
  { key: "cuotita_pagada", section: "cuotitas", title: "Cuota pagada / confirmada", emoji: "✅", trigger: "instant", when: "Al marcarla",
    rules: "A quien cobra (si la marcó la deudora) o a la deudora (si la marcó quien cobra)." },
  { key: "cuotita_deudora", section: "cuotitas", title: "Recordatorio de cuotita", emoji: "🗓️", trigger: "scheduled", defaultTime: "10:00", when: "Del 1 al 5 y después cada 3 días",
    rules: "A cada deudora, una por cuotita con cuotas impagas (también las atrasadas). Del 1 al 5 de cada mes todos los días; después, cada 3 días (8, 11, 14…)." },
  { key: "cuotita_cobra", section: "cuotitas", title: "Aviso a quien cobra la cuotita", emoji: "💵", trigger: "scheduled", defaultTime: "10:00", when: "El 1 y desde el 5 cada 3 días",
    rules: "El día 1: “Este mes te tienen que pagar…”. Desde el 5, cada 3 días: quiénes todavía no pagaron." },

  // --- Calendario ---
  { key: "evento_nuevo", section: "calendario", title: "Evento nuevo", emoji: "✨", trigger: "instant", when: "Al crearlo",
    rules: "A todas menos a quien lo creó. No sale si el evento ya pasó.",
    messages: { kind: "event_new", mode: "random", vars: ["{evento}", "{fecha}"] } },
  { key: "confirmar", section: "calendario", title: "Confirmar asistencia", emoji: "👻", trigger: "scheduled", defaultTime: "10:00", when: "{horas} h después de creado + días antes",
    rules: "A quien todavía no respondió (no a quien lo creó). Se corta al responder o cuando el evento empieza. Si el evento se creó con poca anticipación, no se mandan los pasos que caerían antes del primero. Como mucho uno por día.",
    messages: { kind: "rsvp_reminder", mode: "random", vars: ["{evento}", "{fecha}"] },
    params: [
      { key: "horas", label: "Primer recordatorio (horas después de creado)", type: "number", min: 1, max: 48, suffix: "h", default: 12 },
      { key: "dias", label: "Días antes del evento", type: "steps", options: [30, 21, 14, 7, 3, 2, 1, 0], default: [21, 14, 7, 3, 1, 0] },
    ] },
  { key: "evento_manana", section: "calendario", title: "Mañana: evento", emoji: "⏰", trigger: "scheduled", defaultTime: "10:00", when: "El día anterior",
    rules: "A quienes respondieron Voy o Tal vez: “¿Seguís yendo?”." },
  { key: "evento_hoy", section: "calendario", title: "Hoy: evento", emoji: "🎉", trigger: "scheduled", defaultTime: "08:00", when: "El día del evento",
    rules: "A quienes respondieron Voy o Tal vez: “¡Nos vemos!”." },

  // --- Cumples y frases ---
  { key: "cumple_semana", section: "cumples", title: "Cumple en 7 días", emoji: "🎁", trigger: "scheduled", defaultTime: "08:00", when: "Una semana antes",
    rules: "A todas menos a la cumpleañera (sorpresa).", messages: { kind: "birthday_week", mode: "random", vars: ["{nombre}"] } },
  { key: "cumple_hoy", section: "cumples", title: "Cumple de hoy", emoji: "🎂", trigger: "scheduled", defaultTime: "08:00", when: "El día del cumple",
    rules: "A las demás, una frase al azar. A la cumpleañera: “¡Feliz cumple, perrita! 🎂”. El 29/2 se festeja el 28/2 en años no bisiestos.",
    messages: { kind: "birthday", mode: "random", vars: ["{nombre}"] } },
  { key: "frase_lunes", section: "cumples", title: "Frase de los lunes", emoji: "💬", trigger: "scheduled", defaultTime: "08:00", when: "Todos los lunes",
    rules: "A todas, una frase al azar entre las activas.", messages: { kind: "weekly", mode: "random", vars: [] } },

  // --- Memories ---
  { key: "nuevo_recuerdo", section: "recuerdos", title: "¡Nuevo recuerdo!", emoji: "📸", trigger: "instant", when: "Al subir fotos",
    rules: "A todas menos a quien subió, con cuántas fotos subió en los últimos 15 minutos." },

  // --- Admin ---
  { key: "solicitud_acceso", section: "admin", title: "Nueva solicitud de acceso", emoji: "🙋‍♀️", trigger: "instant", when: "Cuando alguien se registra",
    rules: "A las admins, para que la aprueben.", adminOnly: true },
  { key: "pedido_contrasena", section: "admin", title: "Pedido de cambio de contraseña", emoji: "🔑", trigger: "instant", when: "Cuando alguien la pide",
    rules: "A las admins, para generar una temporal.", adminOnly: true },
];

/** Ajuste global: horario en que no se mandan recordatorios sueltos (los de “Confirmar”). */
export const QUIET_KEY = "no_molestar";
export const QUIET_DEFAULT = { desde: "22:00", hasta: "09:00" };

export const catalogByKey = new Map(CATALOG.map((d) => [d.key, d]));

export type StoredSetting = { key: string; enabled: boolean; send_time: string | null; params: Record<string, unknown> };
export type ResolvedSetting = { enabled: boolean; time: string | null; params: Record<string, unknown> };

/** Ajuste efectivo de un tipo: lo guardado o, si no hay, lo del catálogo. */
export function resolveSetting(def: NotificationDef, stored?: StoredSetting): ResolvedSetting {
  const params: Record<string, unknown> = {};
  for (const p of def.params ?? []) params[p.key] = stored?.params?.[p.key] ?? p.default;
  return { enabled: stored?.enabled ?? true, time: def.trigger === "scheduled" ? (stored?.send_time ?? def.defaultTime ?? null) : null, params };
}

/** Texto de "cuándo" con los parámetros reemplazados ("Cada 2 días"). */
export function whenLabel(def: NotificationDef, s: ResolvedSetting) {
  let w = def.when;
  for (const [k, v] of Object.entries(s.params)) w = w.replaceAll(`{${k}}`, Array.isArray(v) ? v.join("·") : String(v));
  if (def.key === "confirmar") w += ` (${((s.params.dias as number[]) ?? []).join("·")})`;
  return s.time ? `${w} · ${s.time}` : w;
}

/** Todas las horas posibles, de a media hora. */
export const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
