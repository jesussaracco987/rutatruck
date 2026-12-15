import PushNotificationSetup from "../(transportista)/transportista/_components/PushNotificationSetup";
import { AppShell } from "@/app/_components/AppShell";
import { EventsProvider } from "@/app/_components/EventsProvider";
import NotificationRoleSwitch from "@/app/_components/NotificationRoleSwitch";
import { getSession } from "@/lib/dal";

export default async function EmpresaGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  return (
    <EventsProvider vista="empresa">
      <PushNotificationSetup />
      <NotificationRoleSwitch />
      <AppShell role="empresa" isMultiRole={session?.role === "EMPRESA_TRANSPORTISTA"}>{children}</AppShell>
    </EventsProvider>
  );
}
