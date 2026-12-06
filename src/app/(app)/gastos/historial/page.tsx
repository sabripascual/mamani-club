import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";
import { requireActiveMember } from "@/lib/auth/session";
import { getGuestReceivables, getMemberMovements, guestOwedByJuntada, withGuests } from "@/lib/expenses/queries";
import { formatDay, formatMonth, monthKey } from "@/lib/dates";
import { formatMoney } from "@/lib/money/format";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { CuentasTabs } from "@/components/expenses/gastos-tabs";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Tu historial · MAMANÍ CLUB" };

const FILTERS = [
  { key: "", label: "Todas" },
  { key: "debo", label: "Debo" },
  { key: "me-deben", label: "Me deben" },
  { key: "a-mano", label: "A mano" },
] as const;

/** Cuentas → Tu historial: las juntadas en las que estuve o pagué algo, con mi estado en cada una. */
export default async function HistorialPage({ searchParams }: { searchParams: Promise<{ filtro?: string }> }) {
  const { filtro = "" } = await searchParams;
  const { profile } = await requireActiveMember();
  const [moves, guestRows] = await Promise.all([getMemberMovements(profile.id), getGuestReceivables(profile.id)]);
  // Mi saldo en cada juntada, contando lo que me deben las invitadas de mis gastos.
  const fromGuests = guestOwedByJuntada(guestRows);
  const all = moves.map((m) => ({ ...m, net_cents: withGuests(m.net_cents, fromGuests.get(m.juntada.id) ?? 0) }));
  const state = (net: number) => (net < 0 ? "debo" : net > 0 ? "me-deben" : "a-mano");
  const list = all.filter((m) => !filtro || state(m.net_cents) === filtro);
  // Las que debo, primero (la más vieja arriba); el resto, por mes.
  const owing = list.filter((m) => m.net_cents < 0).sort((a, b) => a.juntada.occurred_on.localeCompare(b.juntada.occurred_on));
  const groups = new Map<string, typeof list>();
  for (const m of list.filter((x) => x.net_cents >= 0)) groups.set(monthKey(m.juntada.occurred_on), [...(groups.get(monthKey(m.juntada.occurred_on)) ?? []), m]);

  const row = (m: (typeof list)[number]) => {
    const n = m.net_cents;
    const settled = m.status?.settlement_status === "settled";
    const role = m.paid_cents > 0 ? "pagaste vos" : m.attended ? "fuiste" : "estás en un gasto";
    return (
      <li key={m.juntada.id}>
        <Link href={`/gastos/${m.juntada.id}`} className="flex items-center gap-3 rounded-2xl bg-white p-3 transition hover:bg-white/80">
          <span className={cn("w-1 self-stretch rounded-full", n < 0 ? "bg-rose" : n > 0 ? "bg-lime ring-1 ring-rose/30" : "bg-graphite/15")} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{m.juntada.title}</span>
            <span className="block truncate text-xs text-graphite/55">
              {formatDay(m.juntada.occurred_on)} · {role}{m.consumed_cents > 0 ? ` · tu parte ${formatMoney(m.consumed_cents)}` : ""}
            </span>
          </span>
          <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums",
            n < 0 ? "bg-rose/25 text-rose-dark" : n > 0 ? "bg-powder" : "bg-graphite/5 text-graphite/60")}>
            {n < 0 ? `Debés ${formatMoney(-n)}` : n > 0 ? `Te deben ${formatMoney(n)}` : settled ? "Saldada" : "A mano 🤑"}
          </span>
        </Link>
      </li>
    );
  };

  return (
    <>
      <PageHeader eyebrow="Gastos" title="Cuentas" />
      <CuentasTabs />
      <nav aria-label="Filtrar" className="-mx-5 mb-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
        {FILTERS.map((f) => (
          <Link key={f.key} href={f.key ? `/gastos/historial?filtro=${f.key}` : "/gastos/historial"} scroll={false}
            className={cn("inline-flex h-9 shrink-0 items-center rounded-full px-4 text-sm font-semibold", filtro === f.key ? "bg-lime ring-2 ring-rose" : "bg-white/70 text-graphite/65 ring-1 ring-graphite/10")}>
            {f.label}
          </Link>
        ))}
      </nav>

      {list.length === 0 ? (
        <EmptyState icon={History} title={filtro ? "No hay juntadas con ese filtro" : "Todavía no estuviste en ninguna juntada"}>
          {filtro ? "Probá con “Todas”." : "Cuando vayas a una o pagues algo, aparece acá."}
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-6">
          {owing.length > 0 && (
            <section>
              <h2 className="mb-2 px-1 text-xs font-bold tracking-[0.14em] text-rose-dark uppercase">Tenés que pagar 🐀</h2>
              <ul className="flex flex-col gap-2">{owing.map(row)}</ul>
            </section>
          )}
          {[...groups].map(([key, items]) => (
            <section key={key}>
              <h2 className="mb-2 px-1 text-xs font-bold tracking-[0.14em] text-graphite/50 uppercase">{formatMonth(key)}</h2>
              <ul className="flex flex-col gap-2">{items.map(row)}</ul>
            </section>
          ))}
          <p className="rounded-2xl bg-blush/70 p-3 text-xs text-graphite/65">Solo las juntadas en las que estuviste o pagaste algo. Tocá una para ver el detalle y pagar desde ahí.</p>
        </div>
      )}
    </>
  );
}
