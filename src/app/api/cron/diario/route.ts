import { createAdminClient } from "@/lib/supabase/admin";
import { ensureHolidays } from "@/lib/calendar/holidays";
import { handleClock } from "@/lib/push/run-clock";

export const maxDuration = 60;

/**
 * Respaldo diario de Vercel (13:00 UTC = 10:00 AR): mantiene activa la base (plan
 * gratuito), carga los feriados y corre el mismo reloj de notificaciones (no duplica).
 */
export async function GET(request: Request) {
  return handleClock(request, "diario", async () => {
    await createAdminClient().from("group_settings").select("id").limit(1);
    const now = new Date();
    await ensureHolidays(now.getUTCFullYear());
    if (now.getUTCMonth() === 11) await ensureHolidays(now.getUTCFullYear() + 1);
  });
}
