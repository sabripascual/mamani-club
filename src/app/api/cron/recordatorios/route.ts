import { handleClock } from "@/lib/push/run-clock";

export const maxDuration = 60;

/** Respaldo desde GitHub Actions (cada hora, aproximada): el mismo reloj. Nunca duplica. */
export async function GET(request: Request) {
  return handleClock(request, "recordatorios");
}
