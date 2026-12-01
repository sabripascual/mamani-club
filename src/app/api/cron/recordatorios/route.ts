import { NextResponse } from "next/server";
import { pushConfigured } from "@/lib/push/send";
import { cronAuthorized, logCronRun } from "@/lib/push/cron-log";
import { runRsvpReminders } from "@/lib/push/rsvp-alerts";

export const maxDuration = 60;

/**
 * Cada hora (GitHub Actions, ver .github/workflows/recordatorios.yml): recordatorios para
 * confirmar eventos. El cron diario de Vercel también lo corre, por si este no está.
 */
export async function GET(request: Request) {
  if (!(await cronAuthorized(request, "recordatorios"))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!pushConfigured()) return NextResponse.json({ ok: true, push: "sin claves VAPID" });
  try {
    const r = await runRsvpReminders();
    // Solo se registra si hubo algo para mandar (si no, serían 24 filas por día en el panel).
    if (r.planned) await logCronRun("recordatorios", { ok: true, ...r, detail: `Confirmar eventos ${r.sent}/${r.planned}` });
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    await logCronRun("recordatorios", { ok: false, detail: `Error al mandar: ${e instanceof Error ? e.message : "desconocido"}` });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
