import Link from "next/link";
import { ChevronRight, Ghost, ReceiptText } from "lucide-react";
import { getAlbums } from "@/lib/photos/queries";
import { MemoriesCarousel } from "@/components/photos/memories-carousel";
import { PendingRequestsBanner } from "@/components/admin/pending-banner";
import { pendingRequestsCount } from "@/lib/admin/pending";
import { requireActiveMember } from "@/lib/auth/session";
import { getGuestReceivables, getMemberBalances, getMembers, listJuntadas } from "@/lib/expenses/queries";
import { RecentExpenses } from "@/components/expenses/recent-expenses";
import { myCreditRows } from "@/lib/cuotitas/queries";
import { creditSummary } from "@/lib/cuotitas/credit";
import { birthdaysToday } from "@/lib/calendar/queries";
import { CreditCard, Images, Trophy } from "lucide-react";
import { loadDataset, parseYearMonth, type PeriodParams } from "@/lib/stats/load";
import { formatMoney } from "@/lib/money/format";
import { todayAR } from "@/lib/dates";
import { displayName } from "@/lib/utils";
import { EmptyState } from "@/components/ui/empty-state";
import { Wordmark } from "@/components/brand";
import { Avatar } from "@/components/ui/avatar";
import { signAvatarUrls } from "@/lib/storage/avatars";
import { initials } from "@/lib/utils";
import { InstallHint } from "@/components/pwa/install-hint";
import { YearMonthFilter } from "@/components/stats/year-month-filter";
import { Dashboard } from "@/components/stats/dashboard";
import { PersonalDashboard } from "@/components/stats/personal-dashboard";
import { ViewToggle } from "@/components/stats/view-toggle";
import { NotificationBell } from "@/components/notifications/bell";
import { bellCount, pendingRsvps } from "@/lib/notifications/queries";

export default async function HomePage({ searchParams }: { searchParams: Promise<PeriodParams & { vista?: string }> }) {
  const sp = await searchParams;
  const { profile } = await requireActiveMember();
  const today = todayAR();
  // Todo en una sola tanda de consultas en paralelo.
  const [dataset, balances, { byId }, albums, recent, pendingRequests, myAvatar, cumples, creditRows, bell, pendingEvents, guestOwed] = await Promise.all([
    loadDataset(), getMemberBalances(profile.id), getMembers(), getAlbums({ limit: 12 }), listJuntadas({}, 3),
    profile.role === "admin" ? pendingRequestsCount() : Promise.resolve(0),
    signAvatarUrls([profile.avatar_path]).then((m) => (profile.avatar_path ? (m.get(profile.avatar_path) ?? null) : null)),
    birthdaysToday(today),
    myCreditRows(profile.id, `${today.slice(0, 7)}-01`),
    bellCount(profile.id),
    pendingRsvps(profile.id),
    getGuestReceivables(profile.id),
  ]);
  const mine = balances.find((b) => b.currency === "ARS");
  // "Te deben" = lo que me deben las integrantes + lo que me deben las invitadas de mis gastos.
  const owedToMe = (mine?.owed_to_me_cents ?? 0) + guestOwed.filter((g) => g.currency === "ARS").reduce((a, g) => a + g.amount_cents, 0);
  // ¿Fui a las últimas juntadas? Sale de los datos de las estadísticas (sin otra consulta).
  const attended = new Set(dataset.attendees.filter((a) => a.member_id === profile.id).map((a) => a.juntada_id));
  const { year, month, filters } = parseYearMonth(sp, today);

  return (
    <>
      <header className="mb-6">
        <div className="flex items-start justify-between gap-3">
          <Wordmark className="w-56 sm:w-64" priority />
          <NotificationBell count={bell} />
        </div>
        <Link href="/perfil" className="mt-4 flex items-center gap-3">
          <Avatar src={myAvatar} initials={initials(profile)} size="md" className="ring-rose" />
          <span>
            <span className="block font-display text-[1.6rem] leading-tight font-semibold">Hola, {displayName(profile)} 💖</span>
            <span className="block text-sm text-graphite/60">La cuenta de nuestras juntadas.</span>
          </span>
        </Link>
      </header>
      {cumples.length > 0 && (
        <div className="relative mb-6 overflow-hidden rounded-[var(--radius-card)] bg-rose p-5 text-graphite ring-4 ring-lime/70">
          <span aria-hidden className="absolute -top-3 -right-2 text-6xl opacity-80">🎉</span>
          <p className="text-xs font-semibold uppercase tracking-[0.2em]">¡Hoy hay cumple!</p>
          <p className="mt-1 font-display text-2xl font-semibold">
            {cumples.map((c) => (c.id === profile.id ? "¡Vos! 🎂" : `${c.name} cumple ${c.age}`)).join(" · ")}
          </p>
          <p className="mt-1 text-sm text-graphite/75">{cumples.some((c) => c.id === profile.id) ? "Feliz cumple, perrita. Te queremos 💖" : "Saluden a la perrita 💖"}</p>
        </div>
      )}
      <PendingRequestsBanner count={pendingRequests} />
      <nav aria-label="Accesos rápidos" className="-mx-5 mb-6 flex gap-2 overflow-x-auto px-5 pb-1 lg:hidden [scrollbar-width:none]">
        {[["/cuotitas", "Cuotitas", CreditCard], ["/rankings", "Rankings", Trophy], ["/recuerdos", "Memories", Images]].map(([href, label, Icon]) => {
          const I = Icon as typeof Trophy;
          return (
            <Link key={href as string} href={href as string} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-white/70 px-4 text-sm font-semibold ring-1 ring-graphite/10">
              <I className="size-4 text-rose-dark" /> {label as string}
            </Link>
          );
        })}
      </nav>
      {!profile.birth_date && (
        <Link href="/perfil/editar" className="mb-6 flex items-center gap-3 rounded-[var(--radius-card)] bg-blush p-4 text-sm transition hover:brightness-95">
          <span className="text-2xl">🎂</span>
          <span className="flex-1"><strong>¿Cuándo es tu cumple?</strong><span className="block text-graphite/65">Cargalo en tu perfil para que el club te salude.</span></span>
        </Link>
      )}
      <InstallHint />

      {/* Cómo venís: 😎 todo en 0 · 🐀 debo más · 🤑 me deben más · 😐 parejo. */}
      <div className={`${pendingEvents.length > 0 ? "mb-4" : "mb-8"} rounded-[var(--radius-card)] bg-white/80 p-3 ring-1 ring-graphite/5`}>
        <Link href="/gastos/balances" className="block rounded-2xl transition hover:opacity-90">
        {(() => {
          const owe = mine?.i_owe_cents ?? 0, owed = owedToMe;
          const [emoji, text, label] = owe === 0 && owed === 0 ? ["😎", "Clean, mamita.", "sin deudas"]
            : owe > owed ? ["🐀", "Perfilando a Roedor", "debés más de lo que te deben"]
            : owed > owe ? ["🤑", "Empezá a cobrarles", "te deben más de lo que debés"]
            : ["😐", "Ni fu, ni fa. Parejo.", "empatada"];
          return (
            <div className="mb-2.5 px-1">
              <p className="text-xs font-semibold tracking-[0.14em] text-graphite/50 uppercase">Cómo venís</p>
              <p className="mt-0.5 font-display text-lg leading-snug font-semibold break-words">
                <span role="img" aria-label={label} className="mr-1.5">{emoji}</span>{text}
              </p>
            </div>
          );
        })()}
        <div className="grid grid-cols-2 gap-2">
          <div className="min-w-0 rounded-2xl bg-rose/20 p-3">
            <p className="text-sm text-graphite/65">Debés</p>
            <p className="font-display text-xl font-semibold whitespace-nowrap tabular-nums min-[400px]:text-2xl">{formatMoney(mine?.i_owe_cents ?? 0, "ARS", { round: true })}</p>
          </div>
          <div className="min-w-0 rounded-2xl bg-powder/60 p-3">
            <p className="text-sm text-graphite/65">Te deben</p>
            <p className="font-display text-xl font-semibold whitespace-nowrap tabular-nums min-[400px]:text-2xl">{formatMoney(owedToMe, "ARS", { round: true })}</p>
          </div>
        </div>
        </Link>
        {/* Cuotitas: saldo de cuotitas (− debo / + me deben), lo de este mes y semáforo. Lleva a Cuotitas. */}
        {(() => {
          const c = creditSummary(creditRows, profile.id, today, (v) => formatMoney(v, "ARS", { round: true }));
          const light = !c.show || c.light === "ok"
            ? { label: "Al día", cls: "bg-[#e3f6d3] text-[#2f6b10]", dot: "bg-[#4caf50]" }
            : c.light === "soon"
              ? { label: "Vence pronto", cls: "bg-[#fff1c2] text-[#8a5a00]", dot: "bg-[#f5b400]" }
              : { label: "Atrasada", cls: "bg-[#ffd9dd] text-[#b3122a]", dot: "bg-[#e5383b]" };
          return (
            <Link href="/cuotitas?mias=1" className="mt-2 flex items-center gap-2 rounded-2xl bg-[#ece9f6] p-3 transition hover:brightness-[0.98]">
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-graphite/65">Cuotitas</span>
                <span className={`block font-display text-xl font-semibold whitespace-nowrap tabular-nums min-[400px]:text-2xl ${c.balance < 0 ? "text-[#5b3fa3]" : c.balance > 0 ? "text-[#3d6b12]" : ""}`}>
                  {c.balance < 0 ? "− " : c.balance > 0 ? "+ " : ""}{formatMoney(Math.abs(c.balance), "ARS", { round: true })}
                </span>
                <span className="block text-xs text-graphite/65">{c.show ? c.line : <>Sin cuotitas pendientes 😎 · <span className="font-semibold text-[#5b3fa3]">Cargá una</span></>}</span>
              </span>
              <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ${light.cls}`}>
                <span className={`size-2 rounded-full ${light.dot}`} aria-hidden />{light.label}
              </span>
              <ChevronRight className="size-4 shrink-0 text-[#9b8fc4]" />
            </Link>
          );
        })()}
        <Link href="/gastos/balances" className="mt-2 flex items-center justify-end gap-0.5 px-1 text-sm font-semibold text-rose-dark">Ver detalle <ChevronRight className="size-4" /></Link>
      </div>

      {pendingEvents.length > 0 && (
        <Link href="/calendario?vista=sin-responder" className="mb-6 flex items-center gap-3 rounded-[var(--radius-card)] bg-white/80 p-4 ring-1 ring-graphite/5 transition hover:bg-white">
          <span className="relative inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-lime">
            <Ghost className="size-6" />
            <span className="absolute -top-1 -right-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-dark px-1 text-[11px] font-bold text-white ring-2 ring-cream">{pendingEvents.length}</span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-lg leading-tight font-semibold">Tenés planes sin confirmar</span>
            <span className="block text-sm text-graphite/60">{pendingEvents.length === 1 ? "1 plan espera tu respuesta" : `${pendingEvents.length} planes esperan tu respuesta`}</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-rose-dark" />
        </Link>
      )}


      <div className="mb-8"><RecentExpenses items={recent.map((j) => ({ id: j.id, title: j.title, occurred_on: j.occurred_on, settlement_status: j.summary?.settlement_status ?? "empty", attended: attended.has(j.id) }))} /></div>

      {dataset.juntadas.length === 0 ? (
        <EmptyState icon={ReceiptText} title="Todavía no hay juntadas">
          Cuando carguen la primera, acá aparecen las cuentas y las estadísticas.
          <div className="mt-4">
            <Link href="/gastos/nuevo" className="font-semibold text-rose-dark underline-offset-4 hover:underline">Cargar una juntada</Link>
          </div>
        </EmptyState>
      ) : (
        <>
          <ViewToggle sp={sp} current={sp.vista === "yo" ? "yo" : "grupo"} />
          <YearMonthFilter year={year} month={month} basePath="/" vista={sp.vista} />
          {sp.vista === "yo" ? (
            <PersonalDashboard dataset={dataset} filters={filters} today={today} memberId={profile.id} />
          ) : (
            <Dashboard dataset={dataset} filters={filters} today={today} memberById={byId} />
          )}
        </>
      )}

      {/* Manija Memories: al final, después de las cuentas y las estadísticas. */}
      <div className="mt-10"><MemoriesCarousel albums={albums} /></div>
    </>
  );
}
