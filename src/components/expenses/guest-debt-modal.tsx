"use client";

import { useEffect, useState } from "react";
import { Check, Share2, X } from "lucide-react";
import { formatMoney } from "@/lib/money/format";
import { guestShareMessage, whatsappUrl, type GuestTransfer } from "@/lib/expenses/guest-share";

export type GuestSummary = {
  name: string;
  responsibleName: string;
  total: number;
  transfers: GuestTransfer[];
};

/**
 * Avatar de una invitada que abre el resumen de lo que debe en la juntada, con
 * "Pasale la cuenta 💸" para mandárselo por WhatsApp (ella no usa la app).
 */
export function GuestDebtAvatar({ guest, juntadaTitle, dateLabel, currency }: { guest: GuestSummary; juntadaTitle: string; dateLabel: string; currency: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open]);

  const initial = guest.name.trim().charAt(0).toUpperCase();
  const share = () => {
    const text = guestShareMessage({ guestName: guest.name, juntadaTitle, dateLabel, currency, total: guest.total, transfers: guest.transfers });
    const url = whatsappUrl(text);
    // En la app instalada algunos teléfonos bloquean la ventana nueva: entonces se abre acá.
    if (!window.open(url, "_blank", "noopener")) window.location.href = url;
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Ver lo que debe ${guest.name}`}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-lime text-sm font-bold ring-2 ring-transparent transition hover:ring-rose active:scale-95">
        {initial}
      </button>

      {open && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="invitada-title">
          <button type="button" aria-label="Cerrar" onClick={() => setOpen(false)} className="absolute inset-0 bg-graphite/45" />
          <div className="relative max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-[2rem] bg-cream p-5 shadow-2xl">
            <button type="button" onClick={() => setOpen(false)} aria-label="Cerrar"
              className="absolute top-3 right-3 inline-flex size-9 items-center justify-center rounded-full bg-graphite/5 hover:bg-graphite/10">
              <X className="size-5" />
            </button>

            <div className="flex flex-col items-center text-center">
              <span className="inline-flex size-16 items-center justify-center rounded-full bg-lime font-display text-2xl font-bold ring-4 ring-rose">{initial}</span>
              <h3 id="invitada-title" className="mt-3 font-display text-2xl font-semibold">{guest.name}</h3>
              <p className="text-sm text-graphite/60">Invitada de {guest.responsibleName}</p>
            </div>

            {guest.total === 0 ? (
              <div className="mt-5 flex flex-col items-center rounded-3xl bg-powder p-5 text-center">
                <span className="inline-flex size-11 items-center justify-center rounded-full bg-lime"><Check className="size-5" strokeWidth={2.6} /></span>
                <p className="mt-3 font-display text-lg font-semibold">Está al día</p>
                <p className="mt-1 text-sm text-graphite/65">La perrita invitada ya no tiene deudas pendientes en esta juntada.</p>
              </div>
            ) : (
              <>
                <div className="mt-5 rounded-3xl bg-rose/20 p-4">
                  <p className="text-sm text-graphite/65">Total pendiente en esta juntada</p>
                  <p className="font-display text-3xl font-semibold tabular-nums">{formatMoney(guest.total, currency)}</p>
                </div>
                <p className="mt-4 mb-2 text-sm font-semibold text-graphite/70">Tiene que transferir</p>
                <ul className="divide-y divide-graphite/5 rounded-3xl bg-white/80">
                  {guest.transfers.map((t) => (
                    <li key={t.creditorId} className="flex items-center gap-3 px-4 py-3 text-sm">
                      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-blush text-xs font-bold text-rose-dark">{t.creditorName.charAt(0).toUpperCase()}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">a {t.creditorName}</span>
                        <span className={`block truncate text-xs text-graphite/55 ${t.alias ? "font-mono" : ""}`}>{t.alias ?? "Todavía no cargó alias"}</span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums">{formatMoney(t.cents, currency)}</span>
                    </li>
                  ))}
                </ul>
                <button type="button" onClick={share}
                  className="mt-5 inline-flex h-14 w-full items-center justify-center gap-2 rounded-full border-2 border-rose bg-lime text-base font-semibold text-graphite shadow-lg shadow-rose/20 transition active:scale-[0.98]">
                  <Share2 className="size-5" /> Pasale la cuenta 💸
                </button>
                <p className="mt-2 text-center text-xs text-graphite/50">Se abre WhatsApp con el mensaje listo. Sigue pendiente hasta que se marque Pagado.</p>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
