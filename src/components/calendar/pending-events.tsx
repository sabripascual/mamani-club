import Link from "next/link";
import { ChevronRight, PartyPopper } from "lucide-react";
import { arDate, arTime } from "@/lib/calendar/types";
import type { PendingEvent } from "@/lib/notifications/queries";

const TZ = "America/Argentina/Buenos_Aires";
const MONTH = new Intl.DateTimeFormat("es-AR", { timeZone: TZ, month: "short" });
const WEEKDAY = new Intl.DateTimeFormat("es-AR", { timeZone: TZ, weekday: "long" });
const WD_SHORT = new Intl.DateTimeFormat("es-AR", { timeZone: TZ, weekday: "short" });
const MONTH_LONG = new Intl.DateTimeFormat("es-AR", { timeZone: TZ, month: "long" });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const day = (ts: string) => Number(arDate(ts).slice(8));

/** "Sábado · 20:30 h" · "Sábado · Todo el día" · "Vie 9 al dom 11 de enero". */
export function pendingWhen(e: PendingEvent) {
  if (e.ends_at && arDate(e.ends_at) !== arDate(e.starts_at)) {
    const wd = (ts: string) => WD_SHORT.format(new Date(ts)).replace(".", "");
    return `${cap(wd(e.starts_at))} ${day(e.starts_at)} al ${wd(e.ends_at)} ${day(e.ends_at)} de ${MONTH_LONG.format(new Date(e.ends_at))}`;
  }
  return `${cap(WEEKDAY.format(new Date(e.starts_at)))} · ${e.all_day ? "Todo el día" : `${arTime(e.starts_at)} h`}`;
}

/** Pestaña "Sin responder": eventos que vienen y todavía no respondí. */
export function PendingEvents({ events }: { events: PendingEvent[] }) {
  if (events.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-[var(--radius-card)] bg-white/70 px-6 py-10 text-center">
        <span className="inline-flex size-14 items-center justify-center rounded-full bg-lime"><PartyPopper className="size-6" /></span>
        <p className="mt-3 font-display text-lg font-semibold">¡Estás al día!</p>
        <p className="mt-1 text-sm text-graphite/60">Respondiste todos los planes que vienen.</p>
      </div>
    );
  }
  return (
    <>
      <p className="mb-3 text-sm text-graphite/60">Tocá un plan para confirmar si vas.</p>
      <ul className="overflow-hidden rounded-[var(--radius-card)] bg-white/80">
        {events.map((e) => (
          <li key={e.id} className="border-b border-graphite/5 last:border-0">
            <Link href={`/calendario/${e.id}`} className="flex items-center gap-3 p-3 transition hover:bg-white">
              <span className="flex size-12 shrink-0 flex-col items-center justify-center rounded-2xl bg-blush leading-none">
                <span className="font-display text-xl font-semibold">{day(e.starts_at)}</span>
                <span className="mt-0.5 text-[10px] font-bold tracking-wider text-rose-dark uppercase">{MONTH.format(new Date(e.starts_at)).replace(".", "")}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{e.title}</span>
                <span className="block truncate text-xs text-graphite/55">{pendingWhen(e)}</span>
              </span>
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-lime"><ChevronRight className="size-5" /></span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
