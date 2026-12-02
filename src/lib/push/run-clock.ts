import "server-only";
import { NextResponse } from "next/server";
import { catalogByKey } from "@/lib/notifications/catalog";
import { pushConfigured } from "./send";
import { cronAuthorized, logCronRun, type CronJob } from "./cron-log";
import { runScheduler } from "./scheduler";

/** Corre el reloj de notificaciones desde una ruta de cron y deja registro si mandó algo. */
export async function handleClock(request: Request, job: CronJob, before?: () => Promise<void>) {
  if (!(await cronAuthorized(request, job))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    await before?.();
  } catch {
    // El mantenimiento (feriados, mantener activa la base) no frena los avisos.
  }
  if (!pushConfigured()) {
    await logCronRun(job, { ok: false, detail: "Faltan las claves VAPID en Vercel." });
    return NextResponse.json({ ok: true, push: "sin claves VAPID" });
  }
  try {
    const r = await runScheduler();
    const errors = r.done.filter((d) => d.error);
    if (r.done.length) {
      await logCronRun(job, {
        ok: errors.length === 0,
        planned: r.done.reduce((a, d) => a + d.planned, 0),
        sent: r.done.reduce((a, d) => a + d.sent, 0),
        detail: r.done.map((d) => `${catalogByKey.get(d.job)?.title ?? d.job} ${d.error ? `falló: ${d.error}` : `${d.sent}/${d.planned}`}`).join(" · "),
      });
    }
    return NextResponse.json({ ok: errors.length === 0, ...r });
  } catch (e) {
    await logCronRun(job, { ok: false, detail: `Error del reloj: ${e instanceof Error ? e.message : "desconocido"}` });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
