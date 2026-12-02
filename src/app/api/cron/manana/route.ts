import { handleClock } from "@/lib/push/run-clock";

export const maxDuration = 60;

/** Respaldo diario de Vercel (11:00 UTC = 8:00 AR): el mismo reloj. Nunca duplica. */
export async function GET(request: Request) {
  return handleClock(request, "manana");
}
