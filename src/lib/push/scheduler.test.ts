import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
const { inQuiet, isDue } = await import("./scheduler");

describe("reloj de notificaciones", () => {
  it("manda a la hora elegida y hasta 3 h después, nunca antes", () => {
    expect(isDue("09:59", "10:00")).toBe(false);
    expect(isDue("10:00", "10:00")).toBe(true);
    expect(isDue("12:59", "10:00")).toBe(true);
    expect(isDue("13:00", "10:00")).toBe(false);
  });
  it("no molestar cruza la medianoche", () => {
    expect(inQuiet("23:30", "22:00", "09:00")).toBe(true);
    expect(inQuiet("02:30", "22:00", "09:00")).toBe(true);
    expect(inQuiet("09:00", "22:00", "09:00")).toBe(false);
    expect(inQuiet("14:00", "22:00", "09:00")).toBe(false);
    expect(inQuiet("14:00", "13:00", "15:00")).toBe(true);
  });
});
