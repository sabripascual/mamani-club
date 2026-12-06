import Link from "next/link";
import { createHash } from "node:crypto";
import { ArrowRight, Check, ChevronDown, Scale, Sparkles } from "lucide-react";
import { requireActiveMember } from "@/lib/auth/session";
import { getGuestReceivables, getMembers, getPendingTransfers } from "@/lib/expenses/queries";
import { createClient } from "@/lib/supabase/server";
import { getAliases } from "@/lib/profile/aliases";
import { refundAliasFor } from "@/lib/expenses/refund-alias";
import { byPerson, pairKeySource, pairs, type Pair, type PersonDebt } from "@/lib/money/pairs";
import { formatMoney } from "@/lib/money/format";
import { EmptyState } from "@/components/ui/empty-state";
import { MemberAvatar, memberName } from "@/components/expenses/member-avatar";
import { CopyAlias } from "@/components/copy-alias";
import { OffsetButton, PairPaidButton } from "@/components/expenses/pair-actions";
import { cn } from "@/lib/utils";


const md5 = (s: string) => createHash("md5").update(s).digest("hex");

/**
 * Balances. "mine" (Mi balance): solo lo mío — Debés, Te deben y mis transferencias.
 * "group" (Grupo → Deudas): deudas de todo el grupo y transferencias del resto.
 */
export async function BalanceView({ mode }: { mode: "mine" | "group" }) {
  const { profile } = await requireActiveMember();
  const me = profile.id;
  const isAdmin = profile.role === "admin";
  const [transfers, { byId }, guestOwed] = await Promise.all([getPendingTransfers(), getMembers(), mode === "mine" ? getGuestReceivables(me) : Promise.resolve([])]);

  const relevant = mode === "mine" ? transfers.filter((t) => t.from_member === me || t.to_member === me) : transfers;
  if (relevant.length === 0 && guestOwed.length === 0) {
    return mode === "mine"
      ? <EmptyState icon={Scale} title="¡Estás a mano! 🤑">No le debés nada a nadie y nadie te debe.</EmptyState>
      : <EmptyState icon={Scale} title="¡Todo saldado! 🎉">No hay deudas pendientes en ninguna juntada.</EmptyState>;
  }

  const supabase = await createClient();
  const juntadaIds = [...new Set([...transfers.map((t) => t.juntada_id), ...guestOwed.map((g) => g.juntada_id)])];
  const [{ data: juntadas }, { data: gastos }, aliasesBy, { data: offsets }] = await Promise.all([
    supabase.from("juntadas").select("id, title, occurred_on").in("id", juntadaIds),
    supabase.from("expenses").select("juntada_id, paid_by, refund_alias, created_at").in("juntada_id", juntadaIds).eq("status", "active"),
    getAliases([...new Set(transfers.map((t) => t.to_member))]),
    supabase.from("pair_offsets").select("member_a, member_b, currency, items_key, confirmed_by"),
  ]);
  const juntadaById = new Map((juntadas ?? []).map((j) => [j.id as string, j as { id: string; title: string; occurred_on: string }]));
  const title = (id: string) => juntadaById.get(id)?.title ?? "Juntada";
  const byDate = (a: { juntada_id: string }, b: { juntada_id: string }) =>
    (juntadaById.get(a.juntada_id)?.occurred_on ?? "").localeCompare(juntadaById.get(b.juntada_id)?.occurred_on ?? "");
  // Alias de quien cobra: el que eligió en su último gasto de esas juntadas o su principal.
  const aliasFor = (member: string, ids: string[]) =>
    refundAliasFor((gastos ?? []).filter((g) => ids.includes(g.juntada_id)), member, aliasesBy.get(member)?.[0]?.alias);
  const name = (id: string) => memberName(byId.get(id), me);
  const currencies = [...new Set([...relevant.map((t) => t.currency), ...guestOwed.map((g) => g.currency)])].sort();

  /** Fila de Debés / Te deben: total por persona y, al tocar, el detalle por juntada. */
  const personRow = (p: PersonDebt, owe: boolean) => {
    const alias = owe ? aliasFor(p.other, p.items.map((i) => i.juntada_id)) : null;
    return (
      <li key={`${p.other}-${p.currency}`}>
        <details className="group rounded-2xl bg-white/85">
          <summary className="flex cursor-pointer list-none items-center gap-3 p-3 [&::-webkit-details-marker]:hidden">
            <MemberAvatar m={byId.get(p.other)} />
            <p className="min-w-0 flex-1 truncate text-sm">{owe ? <>Le debés a <strong>{name(p.other)}</strong></> : <strong>{name(p.other)}</strong>}</p>
            <span className="shrink-0 text-right">
              <span className="block font-semibold tabular-nums">{formatMoney(p.total, p.currency)}</span>
              <span className="text-[11px] text-graphite/50">{p.items.length} {p.items.length === 1 ? "juntada" : "juntadas"}</span>
            </span>
            <ChevronDown className="size-4 shrink-0 text-graphite/40 transition group-open:rotate-180" />
          </summary>
          <div className="border-t border-graphite/5 px-3 pt-2 pb-3">
            <ul className="flex flex-col gap-1 text-sm">
              {[...p.items].sort(byDate).map((i) => (
                <li key={i.juntada_id} className="flex items-center justify-between gap-3">
                  <Link href={`/gastos/${i.juntada_id}#saldar`} className="min-w-0 truncate hover:underline">{title(i.juntada_id)}</Link>
                  <span className="shrink-0 tabular-nums">{formatMoney(i.amount_cents, p.currency)}</span>
                </li>
              ))}
            </ul>
            {owe && (alias ? (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-graphite/65">
                alias <span className="truncate font-mono font-semibold text-graphite">{alias}</span> <CopyAlias alias={alias} label />
              </p>
            ) : <p className="mt-2 text-xs text-graphite/45">Todavía no cargó alias</p>)}
          </div>
        </details>
      </li>
    );
  };

  /** Tarjeta de Transferencias sugeridas: neto entre dos con su desglose. */
  const pairCard = (p: Pair, mine: boolean) => {
    const other = mine ? (p.a === me ? p.b : p.a) : null;
    const key = md5(pairKeySource(p.items));
    const owes = (from: string) => (from === p.a ? p.aOwesB : p.bOwesA);
    // Desde mi punto de vista (o, si no es mío, desde quien paga).
    const left = mine ? me : (p.payer ?? p.a);
    const right = mine ? other! : (p.payee ?? p.b);
    const alias = p.payee ? aliasFor(p.payee, p.items.map((i) => i.juntada_id)) : null;
    const canPay = p.net > 0 && (mine || isAdmin);
    const offset = (offsets ?? []).find((o) => o.member_a === p.a && o.member_b === p.b && o.currency === p.currency && o.items_key === key);
    const confirmed = (m: string) => !!offset && (offset.confirmed_by as string[]).includes(m);
    const lineLabel = (from: string) =>
      mine ? (from === me ? "Le debés" : "Te debe") : `${name(from)} le debe`;
    return (
      <li key={`${p.a}-${p.b}-${p.currency}`} className="rounded-3xl bg-white p-4 ring-1 ring-rose/25">
        {p.net > 0 ? (
          <div className="flex items-center gap-3">
            <MemberAvatar m={byId.get(p.payer!)} />
            <ArrowRight className="size-4 shrink-0 text-graphite/35" />
            <MemberAvatar m={byId.get(p.payee!)} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{name(p.payer!)} → {name(p.payee!)}</p>
              <p className="font-display text-2xl font-semibold tabular-nums">{formatMoney(p.net, p.currency)}</p>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <span className="flex shrink-0 -space-x-3"><MemberAvatar m={byId.get(left)} /><MemberAvatar m={byId.get(right)} /></span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-tight">{mine ? <>Se compensaron tus deudas con {name(other!)}</> : <>Se compensaron las deudas de {name(p.a)} y {name(p.b)}</>}</p>
              <p className="text-sm text-graphite/55">No se deben nada</p>
            </div>
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-lime"><Check className="size-5" /></span>
          </div>
        )}

        {p.net > 0 && (mine || isAdmin) && (
          <div className="mt-3 flex items-center justify-between gap-3">
            {alias ? (
              <span className="flex min-w-0 items-center gap-1.5 text-xs text-graphite/60">alias <span className="truncate font-mono font-semibold text-graphite">{alias}</span> <CopyAlias alias={alias} label /></span>
            ) : <span className="text-xs text-graphite/45">{name(p.payee!)} todavía no cargó alias</span>}
            {canPay && <PairPaidButton a={p.a} b={p.b} currency={p.currency} pairKey={key} net={p.net} alias={alias ?? undefined} iReceive={p.payee === me} />}
          </div>
        )}

        {/* Lo que se deben en cada dirección, sin compensar. */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-rose/20 p-2.5">
            <p className="text-xs text-graphite/60">{mine ? "Le debés" : `${name(left)} le debe`}</p>
            <p className="font-semibold tabular-nums">{formatMoney(owes(left), p.currency)}</p>
          </div>
          <div className="rounded-2xl bg-powder/70 p-2.5">
            <p className="text-xs text-graphite/60">{mine ? "Te debe" : `${name(right)} le debe`}</p>
            <p className="font-semibold tabular-nums">{formatMoney(owes(right), p.currency)}</p>
          </div>
        </div>

        <div className="mt-3 border-t border-rose/20 pt-3">
          <p className="mb-1.5 text-[11px] font-bold tracking-[0.14em] text-graphite/50 uppercase">Desglose</p>
          <ul className="flex flex-col gap-1 text-sm">
            {[...p.items].sort(byDate).map((i) => {
              const minus = i.from_member === right;
              return (
                <li key={`${i.juntada_id}-${i.from_member}`} className="grid grid-cols-[1fr_auto_auto] items-center gap-3">
                  <Link href={`/gastos/${i.juntada_id}#saldar`} className="min-w-0 truncate hover:underline">{title(i.juntada_id)}</Link>
                  <span className="text-xs text-graphite/55">{lineLabel(i.from_member)}</span>
                  <span className="w-24 text-right font-semibold tabular-nums">{minus ? "− " : ""}{formatMoney(i.amount_cents, p.currency)}</span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 flex items-center justify-between border-t border-graphite/5 pt-2 text-sm font-semibold">
            <span>{p.net > 0 ? "Neto a transferir" : "Saldo"}</span>
            <span className="tabular-nums">{formatMoney(p.net, p.currency)}</span>
          </p>
        </div>

        {p.net === 0 && mine && (
          <div className="mt-3">
            <p className="mb-3 text-xs text-graphite/60">Cuando las dos marquen Listo, estas deudas quedan pagadas en cada juntada.</p>
            <OffsetButton other={other!} otherName={name(other!)} currency={p.currency} pairKey={key} iConfirmed={confirmed(me)} otherConfirmed={confirmed(other!)} />
          </div>
        )}
      </li>
    );
  };

  return (
    <>
      {currencies.map((cur) => {
        const list = transfers.filter((t) => t.currency === cur);
        const iOwe = byPerson(list, me, "owe");
        const owedToMe = byPerson(list, me, "owed");
        // Invitadas de mis gastos: me pagan directo (no pasan por el saldo de la juntada).
        const guests = guestOwed.filter((g) => g.currency === cur);
        const guestsTotal = guests.reduce((a, g) => a + g.amount_cents, 0);
        const sum = (l: PersonDebt[]) => l.reduce((a, p) => a + p.total, 0);
        // Todas las deudas por dirección (sin compensar), para "Deudas de todo el grupo".
        const directions = new Map<string, { from: string; to: string; total: number; n: number }>();
        for (const t of list) {
          const k = `${t.from_member}>${t.to_member}`;
          const d = directions.get(k) ?? { from: t.from_member, to: t.to_member, total: 0, n: 0 };
          d.total += t.amount_cents;
          d.n += 1;
          directions.set(k, d);
        }
        const allPairs = pairs(list);
        const myPairs = allPairs.filter((p) => p.a === me || p.b === me);
        const otherPairs = allPairs.filter((p) => p.a !== me && p.b !== me);

        return (
          <section key={cur} className="mb-10">
            {currencies.length > 1 && <h2 className="mb-3 font-display text-2xl">{cur}</h2>}

            {mode === "mine" && <>
            <div className="mb-4 rounded-[var(--radius-card)] bg-rose/25 p-4 ring-1 ring-rose/30">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-display text-xl">Lo que vos debés</h3>
                <span className="font-display text-2xl font-semibold tabular-nums">{formatMoney(sum(iOwe), cur)}</span>
              </div>
              {iOwe.length === 0
                ? <p className="mt-1 text-sm text-graphite/65">No le debés nada a nadie 🤑</p>
                : <ul className="mt-3 flex flex-col gap-2">{iOwe.map((p) => personRow(p, true))}</ul>}
            </div>

            <div className="mb-8 rounded-[var(--radius-card)] bg-powder/60 p-4">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-display text-xl">Te deben</h3>
                <span className="font-display text-2xl font-semibold tabular-nums">{formatMoney(sum(owedToMe) + guestsTotal, cur)}</span>
              </div>
              {owedToMe.length === 0 && guests.length === 0
                ? <p className="mt-1 text-sm text-graphite/65">Nadie te debe nada.</p>
                : (
                  <ul className="mt-3 flex flex-col gap-2">
                    {owedToMe.map((p) => personRow(p, false))}
                    {guests.length > 0 && (
                      <li>
                        <details className="group rounded-2xl bg-white/85">
                          <summary className="flex cursor-pointer list-none items-center gap-3 p-3 [&::-webkit-details-marker]:hidden">
                            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-lime text-sm font-bold">👯</span>
                            <p className="min-w-0 flex-1 truncate text-sm"><strong>Invitadas</strong> <span className="text-graphite/55">· te pagan directo</span></p>
                            <span className="shrink-0 text-right">
                              <span className="block font-semibold tabular-nums">{formatMoney(guestsTotal, cur)}</span>
                              <span className="text-[11px] text-graphite/50">{guests.length} {guests.length === 1 ? "invitada" : "invitadas"}</span>
                            </span>
                            <ChevronDown className="size-4 shrink-0 text-graphite/40 transition group-open:rotate-180" />
                          </summary>
                          <ul className="flex flex-col gap-1 border-t border-graphite/5 px-3 pt-2 pb-3 text-sm">
                            {guests.map((g, i) => (
                              <li key={`${g.juntada_id}-${g.guest_name}-${i}`} className="flex items-center justify-between gap-3">
                                <Link href={`/gastos/${g.juntada_id}#invitadas`} className="min-w-0 truncate hover:underline">{g.guest_name} · {title(g.juntada_id)}</Link>
                                <span className="shrink-0 tabular-nums">{formatMoney(g.amount_cents, cur)}</span>
                              </li>
                            ))}
                          </ul>
                        </details>
                      </li>
                    )}
                  </ul>
                )}
            </div>
            </>}

            {mode === "group" && <>
            <h3 className="mb-1 font-display text-xl">Deudas de todo el grupo</h3>
            <p className="mb-3 text-sm text-graphite/55">Pendiente total del grupo: {formatMoney(list.reduce((a, t) => a + t.amount_cents, 0), cur)}</p>
            <ul className="mb-8 flex flex-col gap-2">
              {[...directions.values()].sort((a, b) => b.total - a.total).map((d) => {
                const involved = d.from === me || d.to === me;
                return (
                  <li key={`${d.from}-${d.to}`}>
                    <Link href={`/gastos?integrante=${d.from}`} className={cn("flex items-center gap-3 rounded-2xl p-3 transition hover:bg-white", involved ? "bg-white ring-1 ring-rose/40" : "bg-white/55")}>
                      <MemberAvatar m={byId.get(d.from)} />
                      <ArrowRight className="size-4 shrink-0 text-graphite/35" />
                      <MemberAvatar m={byId.get(d.to)} />
                      <p className="min-w-0 flex-1 truncate text-sm"><strong>{name(d.from)}</strong> {d.from === me ? "le debés" : "le debe"} a <strong>{name(d.to)}</strong></p>
                      <span className="shrink-0 text-right">
                        <span className="block font-semibold tabular-nums">{formatMoney(d.total, cur)}</span>
                        <span className="text-[11px] text-graphite/50">{d.n} {d.n === 1 ? "juntada" : "juntadas"}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            </>}

            {(mode === "mine" ? myPairs : otherPairs).length > 0 && (
            <div className="rounded-[var(--radius-card)] bg-blush/70 p-4">
              <p className="flex items-center gap-2 font-display text-xl font-semibold"><Sparkles className="size-5 text-rose-dark" /> Transferencias sugeridas</p>
              <p className="mt-1 mb-4 text-sm text-graphite/65">
                Juntamos lo que se deben entre dos y te mostramos una sola transferencia. Cuando la hagas, marcala como pagada y se actualiza en cada juntada.
              </p>
              {mode === "mine" && myPairs.length > 0 && (
                <>
                  <p className="mb-2 text-[11px] font-bold tracking-[0.14em] text-graphite/50 uppercase">Tus transferencias</p>
                  <ul className="mb-5 flex flex-col gap-3">{myPairs.map((p) => pairCard(p, true))}</ul>
                </>
              )}
              {mode === "group" && otherPairs.length > 0 && (
                <>
                  <p className="text-[11px] font-bold tracking-[0.14em] text-graphite/50 uppercase">Entre las demás</p>
                  <p className="mb-2 text-xs text-graphite/55">Solo para que sepas cómo están las cuentas, vieja chismosa.</p>
                  <ul className="flex flex-col gap-3">{otherPairs.map((p) => pairCard(p, false))}</ul>
                </>
              )}
            </div>
            )}
          </section>
        );
      })}
    </>
  );
}
