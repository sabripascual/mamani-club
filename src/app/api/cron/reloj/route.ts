import { handleClock } from "@/lib/push/run-clock";

export const maxDuration = 60;

/**
 * El reloj de notificaciones: cada 30 minutos (cron de Supabase con pg_cron). Manda cada
 * tipo programado a la hora elegida en el panel y los recordatorios para confirmar.
 */
export async function GET(request: Request) {
  return handleClock(request, "reloj");
}
