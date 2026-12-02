import { redirect } from "next/navigation";
import { requireActiveMember } from "@/lib/auth/session";
import { BottomNav, SideNav } from "@/components/nav/app-nav";
import { pendingRequestsCount } from "@/lib/admin/pending";
import { CelebrationHost } from "@/components/payment-celebration";
import { Footer } from "@/components/footer";
import { PushOnboarding } from "@/components/pwa/push-onboarding";
import { vapidPublicKey } from "@/lib/push/send";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireActiveMember();
  if (profile.must_change_password) redirect("/cambiar-contrasena");

  const isAdmin = profile.role === "admin";
  const isMod = isAdmin || profile.role === "moderator";
  const pending = isAdmin ? await pendingRequestsCount() : 0;

  return (
    <div className="flex min-h-dvh">
      <SideNav isAdmin={isMod} pendingRequests={pending} />
      <main className="mx-auto w-full min-w-0 max-w-3xl flex-1 px-5 pt-[max(1.75rem,env(safe-area-inset-top))] pb-[calc(8rem+env(safe-area-inset-bottom))] lg:px-10 lg:pt-12 lg:pb-16">
        {children}
        <Footer />
      </main>
      <BottomNav pendingRequests={pending} />
      <CelebrationHost />
      {/* Paso obligatorio: activar las notificaciones en este dispositivo. */}
      <PushOnboarding vapidKey={vapidPublicKey()} />
    </div>
  );
}
