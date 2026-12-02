"use client";

import { useState, useTransition } from "react";
import { Check, Clock, Loader2 } from "lucide-react";
import { confirmPairOffset, settlePair } from "@/lib/expenses/actions";
import { celebrate } from "@/components/payment-celebration";
import { cn } from "@/lib/utils";

/** "Pagado" del neto: salda todas las deudas del desglose en cada juntada. */
export function PairPaidButton({ a, b, currency, pairKey, net, alias, iReceive }: {
  a: string; b: string; currency: string; pairKey: string; net: number; alias?: string; iReceive: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex flex-col items-end">
      <button type="button" disabled={pending}
        onClick={() => start(async () => {
          setError(null);
          const r = await settlePair(a, b, currency, pairKey, net, alias);
          if (!r.ok) return setError(r.error ?? "No se pudo registrar");
          celebrate(iReceive ? "¡Te pagaron, perrita!" : "¡Gracias perrita!");
        })}
        className="inline-flex h-11 items-center gap-1.5 rounded-full bg-graphite px-5 text-sm font-semibold text-cream transition active:scale-95 disabled:opacity-60">
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Pagado
      </button>
      {error && <span className="mt-1 max-w-56 text-right text-xs text-rose-dark">{error}</span>}
    </span>
  );
}

/** Neto $0: "Listo". Con las dos confirmaciones quedan a mano en cada juntada. */
export function OffsetButton({ other, otherName, currency, pairKey, iConfirmed, otherConfirmed }: {
  other: string; otherName: string; currency: string; pairKey: string; iConfirmed: boolean; otherConfirmed: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [mine, setMine] = useState(iConfirmed);
  return (
    <div className="flex flex-col gap-3">
      {(mine || otherConfirmed) && (
        <div className="flex flex-col gap-1.5 rounded-2xl bg-cream p-3 text-sm">
          <p className={cn("flex items-center gap-2", !mine && "text-graphite/55")}>
            {mine ? <Check className="size-4" /> : <Clock className="size-4" />}{mine ? <><strong>Vos</strong> confirmaste</> : <>Falta que <strong>vos</strong> confirmes</>}
          </p>
          <p className={cn("flex items-center gap-2", !otherConfirmed && "text-graphite/55")}>
            {otherConfirmed ? <Check className="size-4" /> : <Clock className="size-4" />}
            {otherConfirmed ? <><strong>{otherName}</strong> confirmó</> : <>Falta que <strong>{otherName}</strong> confirme</>}
          </p>
        </div>
      )}
      {mine ? (
        <button type="button" disabled className="h-12 rounded-full bg-graphite/10 font-semibold text-graphite/50">Esperando a {otherName}</button>
      ) : (
        <button type="button" disabled={pending}
          onClick={() => start(async () => {
            setError(null);
            const r = await confirmPairOffset(other, currency, pairKey);
            if (!r.ok) return setError(r.error ?? "No se pudo confirmar");
            setMine(true);
            if (r.done) celebrate("¡Quedaron a mano!");
          })}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-graphite font-semibold text-cream transition active:scale-[0.98] disabled:opacity-60">
          {pending && <Loader2 className="size-4 animate-spin" />} Listo
        </button>
      )}
      {error && <p className="text-sm text-rose-dark">{error}</p>}
    </div>
  );
}
