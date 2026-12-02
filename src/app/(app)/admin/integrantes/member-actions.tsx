"use client";

import { useState, useTransition } from "react";
import { KeyRound, UserMinus, UserPlus, Copy } from "lucide-react";
import { resetMemberPassword, setMemberRole, setMemberStatus, type AdminResult } from "@/lib/admin/actions";
import { setBroadcastPermission } from "@/lib/admin/notification-actions";
import { ROLE_LABEL, type MemberRole, type MemberStatus } from "@/lib/auth/types";
import { cn } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";

type M = { id: string; role: MemberRole; status: MemberStatus; name: string };

export function MemberActions({ member, isMe, canBroadcast = false }: { member: M; isMe: boolean; canBroadcast?: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  function run(fn: () => Promise<AdminResult>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Error");
      if (res.password) setPassword(res.password);
    });
  }

  const btn =
    "inline-flex h-9 items-center gap-1.5 rounded-full bg-cream px-3 text-[13px] font-semibold text-graphite/75 ring-1 ring-graphite/10 transition hover:text-graphite disabled:opacity-50";

  return (
    <div className="mt-4 flex flex-col gap-3">
      {member.status === "active" && (
        <div role="radiogroup" aria-label={`Rol de ${member.name}`} className="grid grid-cols-3 rounded-full bg-graphite/5 p-1">
          {(["member", "moderator", "admin"] as MemberRole[]).map((r) => {
            const on = member.role === r;
            return (
              <button key={r} type="button" role="radio" aria-checked={on} disabled={pending || on}
                onClick={() => run(() => setMemberRole(member.id, r), `¿Cambiar a ${member.name} a ${ROLE_LABEL[r]}?${r === "moderator" ? "\nVa a poder editar notificaciones y categorías." : ""}`)}
                className={cn("h-9 rounded-full text-xs font-semibold transition disabled:cursor-default",
                  on ? (r === "moderator" ? "bg-lime text-graphite ring-2 ring-rose" : "bg-white text-graphite shadow-sm") : "text-graphite/55 hover:text-graphite")}>
                {ROLE_LABEL[r]}
              </button>
            );
          })}
        </div>
      )}
      {member.status === "active" && member.role === "moderator" && (
        <label className="flex items-center justify-between gap-3 rounded-2xl bg-cream p-3 text-sm">
          <span><strong>Puede usar “Enviar ahora”</strong><span className="block text-xs text-graphite/55">Mandar notificaciones manuales a todo el grupo o a algunas.</span></span>
          <input type="checkbox" className="size-5 accent-rose-dark" checked={canBroadcast} disabled={pending}
            onChange={(e) => run(() => setBroadcastPermission(member.id, e.target.checked).then((r) => ({ ok: r.ok, error: r.error })),
              e.target.checked ? `¿Dejar que ${member.name} mande notificaciones manuales?` : undefined)} />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        {member.status === "active" && !isMe && (
          <button
            className={btn}
            disabled={pending}
            onClick={() => {
              const reason = window.prompt(`¿Por qué desactivás a ${member.name}? (opcional)\nSu historial se conserva.`);
              if (reason === null) return;
              run(() => setMemberStatus(member.id, "inactive", reason));
            }}
          >
            <UserMinus className="size-4" /> Desactivar
          </button>
        )}
        {member.status === "inactive" && (
          <button className={btn} disabled={pending} onClick={() => run(() => setMemberStatus(member.id, "active"))}>
            <UserPlus className="size-4" /> Reactivar
          </button>
        )}
        {!isMe && (
          <button
            className={btn}
            disabled={pending}
            onClick={() => run(() => resetMemberPassword(member.id), `¿Generar una contraseña temporal para ${member.name}? La actual deja de funcionar.`)}
          >
            <KeyRound className="size-4" /> Contraseña temporal
          </button>
        )}
      </div>
      {error && <Alert>{error}</Alert>}
      {password && (
        <Alert tone="info">
          <p>
            Contraseña temporal de {member.name}. Pasásela por privado: se muestra <strong>solo esta vez</strong> y le
            vamos a pedir que la cambie al ingresar.
          </p>
          <div className="mt-2 flex items-center gap-2">
            <code className="rounded-lg bg-white px-3 py-1.5 font-mono text-base">{password}</code>
            <button
              className={btn}
              onClick={async () => {
                await navigator.clipboard.writeText(password);
                setCopied(true);
              }}
            >
              <Copy className="size-4" /> {copied ? "Copiada" : "Copiar"}
            </button>
          </div>
        </Alert>
      )}
    </div>
  );
}
