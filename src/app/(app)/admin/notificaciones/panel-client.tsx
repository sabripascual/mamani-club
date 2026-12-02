"use client";

import { actionButtonClass } from "@/components/ui/action-card";
import { useState, useTransition } from "react";
import { BellRing, Check, Loader2, Pencil, Plus, Send, Trash2, X } from "lucide-react";
import {
  addMessage, broadcast, deleteMessage, runDebtRemindersNow, saveSetting, toggleMessage, updateMessage, type NResult,
} from "@/lib/admin/notification-actions";
import { TIME_OPTIONS, type ParamDef } from "@/lib/notifications/catalog";
import { cn } from "@/lib/utils";

type Msg = { id: string; title: string; body: string; active: boolean };
const input = "h-11 w-full min-w-0 rounded-xl border border-graphite/10 bg-white px-3 text-sm outline-none focus:border-rose focus:ring-4 focus:ring-rose/15";

function useRun() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const run = (fn: () => Promise<NResult>, okText?: (r: NResult) => string, after?: () => void) =>
    start(async () => {
      setMsg(null);
      const r = await fn();
      if (!r.ok) setMsg({ tone: "error", text: r.error ?? "Error" });
      else { if (okText) setMsg({ tone: "ok", text: okText(r) }); after?.(); }
    });
  return { pending, msg, run };
}

/** Interruptor rosa (on/off). */
export function Switch({ on, onChange, disabled, label }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
      className={cn("relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50", on ? "bg-rose" : "bg-graphite/20")}>
      <span className={cn("absolute top-1 size-4 rounded-full bg-white shadow transition-all", on ? "left-6" : "left-1")} />
    </button>
  );
}

/** Interruptor de un tipo, directo desde la lista. */
export function SettingToggle({ settingKey, enabled, time, params, label }: { settingKey: string; enabled: boolean; time: string | null; params: Record<string, unknown>; label: string }) {
  const { pending, msg, run } = useRun();
  const [on, setOn] = useState(enabled);
  return (
    <span className="flex flex-col items-end">
      <Switch on={on} disabled={pending} label={label} onChange={(v) => { setOn(v); run(() => saveSetting(settingKey, v, time, params), undefined); }} />
      {msg?.tone === "error" && <span className="mt-1 max-w-40 text-right text-[11px] text-rose-dark">{msg.text}</span>}
    </span>
  );
}

/** Horario y reglas de un tipo. */
export function SettingForm({ settingKey, scheduled, enabled, time, params, defs }: {
  settingKey: string; scheduled: boolean; enabled: boolean; time: string | null; params: Record<string, unknown>; defs: ParamDef[];
}) {
  const { pending, msg, run } = useRun();
  const [on, setOn] = useState(enabled);
  const [t, setT] = useState(time ?? "10:00");
  const [p, setP] = useState<Record<string, unknown>>(params);
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => saveSetting(settingKey, on, scheduled ? t : null, p), () => "¡Guardado!"); }} className="flex flex-col gap-4">
      <label className="flex items-center justify-between gap-3">
        <span><span className="block font-semibold">{on ? "Activada" : "Pausada"}</span><span className="block text-xs text-graphite/55">{on ? "Se manda normalmente." : "No se manda hasta que la actives."}</span></span>
        <Switch on={on} onChange={setOn} label="Activada" />
      </label>
      {scheduled && (
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-graphite/80">¿A qué hora sale?</span>
          <select value={t} onChange={(e) => setT(e.target.value)} className={cn(input, "text-base font-semibold")}>
            {TIME_OPTIONS.map((o) => <option key={o} value={o}>{o} h</option>)}
          </select>
          <span className="text-xs text-graphite/55">Hora argentina. Si el reloj se atrasa, sale igual dentro de las 3 horas siguientes.</span>
        </label>
      )}
      {defs.map((d) => (
        <div key={d.key} className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-graphite/80">{d.label}</span>
          {d.type === "number" && (
            <span className="flex items-center gap-2">
              <input type="number" inputMode="numeric" min={d.min} max={d.max} value={String(p[d.key] ?? d.default)}
                onChange={(e) => setP({ ...p, [d.key]: Number(e.target.value) })} className={cn(input, "w-24 text-base font-semibold")} />
              <span className="text-sm text-graphite/60">{d.suffix}</span>
            </span>
          )}
          {d.type === "steps" && (
            <span className="flex flex-wrap gap-2">
              {d.options.map((o) => {
                const list = (p[d.key] as number[]) ?? d.default;
                const sel = list.includes(o);
                return (
                  <button type="button" key={o} aria-pressed={sel} onClick={() => setP({ ...p, [d.key]: sel ? list.filter((x) => x !== o) : [...list, o] })}
                    className={cn("inline-flex size-11 items-center justify-center rounded-full text-sm font-bold transition", sel ? "bg-graphite text-cream" : "bg-graphite/5 text-graphite/45")}>
                    {o}
                  </button>
                );
              })}
              <span className="w-full text-xs text-graphite/55">0 = el mismo día del evento.</span>
            </span>
          )}
        </div>
      ))}
      <button disabled={pending} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-graphite font-semibold text-cream disabled:opacity-50">
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Guardar cambios
      </button>
      {msg && <p className={cn("text-sm", msg.tone === "error" ? "text-rose-dark" : "text-graphite/70")}>{msg.text}</p>}
    </form>
  );
}

/** Horario de no molestar (los recordatorios para confirmar no salen de noche). */
export function QuietForm({ enabled, desde, hasta }: { enabled: boolean; desde: string; hasta: string }) {
  const { pending, msg, run } = useRun();
  const [on, setOn] = useState(enabled);
  const [a, setA] = useState(desde);
  const [b, setB] = useState(hasta);
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => saveSetting("no_molestar", on, null, { desde: a, hasta: b }), () => "¡Guardado!"); }} className="flex flex-col gap-3">
      <label className="flex items-center justify-between gap-3">
        <span className="text-sm"><strong>No molestar</strong><span className="block text-xs text-graphite/55">Los recordatorios para confirmar que caen de noche salen al terminar este horario.</span></span>
        <Switch on={on} onChange={setOn} label="No molestar" />
      </label>
      <span className="flex items-center gap-2 text-sm">
        de <select value={a} onChange={(e) => setA(e.target.value)} className={cn(input, "w-28")}>{TIME_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select>
        a <select value={b} onChange={(e) => setB(e.target.value)} className={cn(input, "w-28")}>{TIME_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select>
      </span>
      <button disabled={pending} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-graphite text-sm font-semibold text-cream disabled:opacity-50">
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Guardar
      </button>
      {msg && <p className={cn("text-sm", msg.tone === "error" ? "text-rose-dark" : "text-graphite/70")}>{msg.text}</p>}
    </form>
  );
}

/** Una frase: se puede pausar, editar o borrar. */
function MessageRow({ m, index, pending, run }: { m: Msg; index?: number; pending: boolean; run: ReturnType<typeof useRun>["run"] }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(m.title);
  const [body, setBody] = useState(m.body);
  if (editing) {
    return (
      <li className="flex flex-col gap-2 rounded-2xl bg-white p-3 ring-1 ring-rose/40">
        <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} aria-label="Título" />
        <input className={input} value={body} onChange={(e) => setBody(e.target.value)} maxLength={200} aria-label="Texto" />
        <span className="flex gap-2">
          <button type="button" disabled={pending} onClick={() => run(() => updateMessage(m.id, title, body), undefined, () => setEditing(false))}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-graphite text-sm font-semibold text-cream"><Check className="size-4" /> Guardar</button>
          <button type="button" onClick={() => { setEditing(false); setTitle(m.title); setBody(m.body); }} aria-label="Cancelar"
            className="inline-flex size-10 items-center justify-center rounded-xl bg-graphite/5"><X className="size-4" /></button>
        </span>
      </li>
    );
  }
  return (
    <li className={cn("flex items-start gap-2 rounded-2xl bg-white/80 p-3", !m.active && "opacity-50")}>
      {index !== undefined && <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-graphite text-[11px] font-bold text-cream">{index}</span>}
      <div className="min-w-0 flex-1 text-sm"><p className="font-semibold break-words">{m.title}</p><p className="break-words text-graphite/65">{m.body}</p></div>
      <button type="button" disabled={pending} onClick={() => setEditing(true)} aria-label="Editar"
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-graphite/55 hover:bg-white"><Pencil className="size-4" /></button>
      <Switch on={m.active} disabled={pending} label={m.active ? "Pausar" : "Activar"} onChange={(v) => run(() => toggleMessage(m.id, v))} />
      <button type="button" disabled={pending} onClick={() => { if (window.confirm("¿Borrar esta frase?")) run(() => deleteMessage(m.id)); }} aria-label="Borrar"
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-graphite/55 hover:text-rose-dark"><Trash2 className="size-4" /></button>
    </li>
  );
}

/** Frases de un tipo: al azar (sin repetir la anterior) o en orden (una por paso). */
export function MessagePool({ kind, mode = "random", messages, hint, vars = [], placeholderTitle, placeholderBody }: {
  kind: "weekly" | "birthday" | "birthday_week" | "event_new" | "rsvp_reminder" | "debtor" | "creditor" | "guest_debt";
  mode?: "random" | "sequence"; messages: Msg[]; hint: string; vars?: string[]; placeholderTitle: string; placeholderBody: string;
}) {
  const { pending, msg, run } = useRun();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [all, setAll] = useState(false);
  const shown = all || mode === "sequence" ? messages : messages.slice(0, 6);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-graphite/55">{hint}{vars.length > 0 && <> Variables: <span className="font-mono">{vars.join(" ")}</span>.</>}</p>
      <ul className="flex flex-col gap-2">
        {shown.map((m, i) => <MessageRow key={m.id} m={m} index={mode === "sequence" ? i + 1 : undefined} pending={pending} run={run} />)}
        {messages.length === 0 && <li className="text-sm text-graphite/55">Todavía no hay frases: se usan las de siempre.</li>}
      </ul>
      {!all && mode === "random" && messages.length > 6 && (
        <button type="button" onClick={() => setAll(true)} className="text-sm font-semibold text-rose-dark">Ver las {messages.length}</button>
      )}
      <form onSubmit={(e) => { e.preventDefault(); run(() => addMessage(kind, title, body), undefined, () => { setTitle(""); setBody(""); }); }}
        className="flex flex-col gap-2 rounded-2xl bg-white/50 p-3 ring-1 ring-graphite/5">
        <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={placeholderTitle} maxLength={80} aria-label="Título" />
        <input className={input} value={body} onChange={(e) => setBody(e.target.value)} placeholder={placeholderBody} maxLength={200} aria-label="Texto" />
        <button disabled={pending || !title.trim() || !body.trim()} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border-2 border-rose bg-lime text-sm font-semibold text-graphite disabled:opacity-40">
          <Plus className="size-4" /> {mode === "sequence" ? "Agregar un paso al final" : "Agregar frase"}
        </button>
      </form>
      {msg && <p className={cn("text-sm", msg.tone === "error" ? "text-rose-dark" : "text-graphite/70")}>{msg.text}</p>}
    </div>
  );
}

export function BroadcastForm({ members }: { members: { id: string; name: string }[] }) {
  const { pending, msg, run } = useRun();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [all, setAll] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      if (!window.confirm(`¿Mandar ahora a ${all ? "todas" : `${picked.length} integrantes`}?`)) return;
      run(() => broadcast(title, body, all ? "all" : picked, "/"), (r) => `Enviada a ${r.sent} ${r.sent === 1 ? "integrante" : "integrantes"} con notificaciones activadas.`, () => { setTitle(""); setBody(""); });
    }} className="flex flex-col gap-3">
      <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título (ej: ¡Asado este sábado!)" maxLength={80} aria-label="Título" />
      <textarea className={cn(input, "h-auto py-2")} rows={2} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Texto" maxLength={200} aria-label="Texto" />
      <div className="flex flex-wrap gap-2 text-sm">
        <button type="button" onClick={() => setAll(true)} className={cn("h-9 rounded-full px-4 font-semibold", all ? "bg-graphite text-cream" : "bg-white/70 ring-1 ring-graphite/10")}>Todas</button>
        <button type="button" onClick={() => setAll(false)} className={cn("h-9 rounded-full px-4 font-semibold", !all ? "bg-graphite text-cream" : "bg-white/70 ring-1 ring-graphite/10")}>Elegir</button>
      </div>
      {!all && (
        <div className="flex flex-wrap gap-2">
          {members.map((m) => (
            <button type="button" key={m.id} onClick={() => setPicked((p) => (p.includes(m.id) ? p.filter((x) => x !== m.id) : [...p, m.id]))}
              className={cn("h-9 rounded-full px-3 text-sm font-semibold", picked.includes(m.id) ? "bg-lime ring-1 ring-graphite" : "bg-white/70 ring-1 ring-graphite/10")}>{m.name}</button>
          ))}
        </div>
      )}
      <button disabled={pending || !title.trim() || !body.trim() || (!all && picked.length === 0)}
        className={cn(actionButtonClass, "h-12")}>
        <Send className="size-4" /> Enviar ahora
      </button>
      {msg && <p className={cn("text-sm", msg.tone === "error" ? "text-rose-dark" : "text-graphite/70")}>{msg.text}</p>}
    </form>
  );
}

/** Manda ahora los recordatorios de deuda del día (no duplica los que ya salieron hoy). */
export function RunRemindersButton() {
  const { pending, msg, run } = useRun();
  return (
    <div>
      <button disabled={pending} onClick={() => run(() => runDebtRemindersNow(), (r) => {
        const x = r as NResult & { planned?: number };
        return x.planned ? `Listo: ${x.sent ?? 0} de ${x.planned} avisos llegaron a algún dispositivo.` : "No había recordatorios pendientes para hoy.";
      })}
        className="inline-flex h-11 items-center gap-2 rounded-full bg-graphite px-5 text-sm font-semibold text-cream disabled:opacity-50">
        {pending ? <Loader2 className="size-4 animate-spin" /> : <BellRing className="size-4" />} Mandar recordatorios de deuda y cuotitas ahora
      </button>
      {msg && <p className={cn("mt-2 text-sm", msg.tone === "error" ? "text-rose-dark" : "text-graphite/70")}>{msg.text}</p>}
    </div>
  );
}
