import { redirect } from "next/navigation";
import { requireModerator } from "@/lib/auth/session";

export default async function AdminIndex() {
  const { profile } = await requireModerator();
  redirect(profile.role === "admin" ? "/admin/solicitudes" : "/admin/notificaciones");
}
