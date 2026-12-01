import { formatMoney } from "@/lib/money/format";

export type GuestDebtLine = { creditorId: string; creditorName: string; alias: string | null; cents: number; paid: boolean };
export type GuestTransfer = { creditorId: string; creditorName: string; alias: string | null; cents: number };

/** Una invitada se identifica por su responsable y su nombre (sin importar mayúsculas). */
export const guestKey = (responsibleId: string, name: string) => `${responsibleId}|${name.trim().toLowerCase()}`;

/** Lo pendiente de una invitada: lo ya pagado no cuenta; varias deudas con la misma acreedora, una sola línea. */
export function guestTransfers(lines: GuestDebtLine[]): { total: number; transfers: GuestTransfer[] } {
  const by = new Map<string, GuestTransfer>();
  for (const l of lines) {
    if (l.paid || l.cents <= 0) continue;
    const t = by.get(l.creditorId) ?? { creditorId: l.creditorId, creditorName: l.creditorName, alias: l.alias, cents: 0 };
    t.cents += l.cents;
    t.alias ??= l.alias;
    by.set(l.creditorId, t);
  }
  const transfers = [...by.values()].sort((a, b) => b.cents - a.cents);
  return { total: transfers.reduce((a, t) => a + t.cents, 0), transfers };
}

const money = (cents: number, currency: string) => formatMoney(cents, currency).replace(/\s/g, "");

/** El mensaje definido por la PO, con una línea por acreedora. */
export function guestShareMessage(p: { guestName: string; juntadaTitle: string; dateLabel: string; currency: string; total: number; transfers: GuestTransfer[] }) {
  const lines = p.transfers.map((t) =>
    `• ${money(t.cents, p.currency)} a ${t.creditorName} ${t.alias ? `al alias ${t.alias}` : "(pedile el alias)"}`);
  return [
    `¡Hola ${p.guestName}! 💖 Te pasamos lo tuyo de ${p.juntadaTitle} (${p.dateLabel}). En total es ${money(p.total, p.currency)} y tenés que transferir:`,
    "",
    ...lines,
    "",
    "Graciasss, reina!",
  ].join("\n");
}

/** Link de WhatsApp con el mensaje escrito: la integrante elige el contacto. */
export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
