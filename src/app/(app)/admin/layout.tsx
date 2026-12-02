import { requireModerator } from "@/lib/auth/session";
import { AdminTabs } from "./tabs";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireModerator();
  return (
    <>
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-rose-dark">{profile.role === "admin" ? "Administración" : "Panel de moderadora"}</p>
      <AdminTabs isAdmin={profile.role === "admin"} />
      {children}
    </>
  );
}
