/**
 * Recordatorios de invitadas que no pagaron: le llegan a su RESPONSABLE (la invitada no
 * tiene la app). Desde el día siguiente a cargar el gasto y después cada 2 días, hasta
 * que la responsable o una admin marquen que pagó.
 */
export type GuestDebt = {
  share_id: string;
  juntada_id: string;
  juntada_title: string;
  guest_name: string;
  responsible_id: string;
  creditor_name: string;
  amount_cents: number;
  currency: string;
  created_on: string; // AAAA-MM-DD (hora AR)
};

export type GuestReminder = {
  kind: "guest_debt"; member_id: string; juntada_id: string; ref_id: string; title: string; body: string; url: string; tag: string;
};

const days = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export function planGuestReminders(
  today: string, debts: GuestDebt[], canNotify: (memberId: string) => boolean, money: (cents: number, currency: string) => string,
  /** Desde el panel: cada cuántos días y la frase ({invitada}, {monto}, {acreedora}, {juntada}). */
  opts: { every?: number; message?: { title: string; body: string } } = {},
): GuestReminder[] {
  const every = opts.every ?? 2;
  const fill = (s: string, d: GuestDebt) => s.replaceAll("{invitada}", d.guest_name).replaceAll("{monto}", money(d.amount_cents, d.currency))
    .replaceAll("{acreedora}", d.creditor_name).replaceAll("{juntada}", d.juntada_title);
  return debts
    .filter((d) => d.amount_cents > 0 && canNotify(d.responsible_id))
    .filter((d) => { const n = days(d.created_on, today); return n >= 1 && (n - 1) % every === 0; })
    .map((d) => opts.message ? ({
      kind: "guest_debt" as const, member_id: d.responsible_id, juntada_id: d.juntada_id, ref_id: d.share_id,
      title: fill(opts.message.title, d), body: fill(opts.message.body, d), url: `/gastos/${d.juntada_id}#invitadas`, tag: `invitada-${d.share_id}`,
    }) : ({
      kind: "guest_debt",
      member_id: d.responsible_id,
      juntada_id: d.juntada_id,
      ref_id: d.share_id,
      title: `Tu invitada ${d.guest_name} sigue debiendo 🐀`,
      body: `Le debe ${money(d.amount_cents, d.currency)} a ${d.creditor_name} por ${d.juntada_title}. Cuando pague, marcalo en la juntada.`,
      url: `/gastos/${d.juntada_id}#invitadas`,
      tag: `invitada-${d.share_id}`,
    }));
}
