"use client";

import { usePathname } from "next/navigation";
import { BottomTabBar } from "./BottomTabBar";
import { SideNav } from "./SideNav";

// Un hilo de chat abierto se ve full-screen, sin la tab bar de abajo — como
// WhatsApp. La barra de arriba (banner de disponibilidad, etc.) también se
// oculta ahí para que la conversación ocupe toda la pantalla.
const FULLSCREEN_PREFIXES = ["/empresa/conversaciones/", "/transportista/conversaciones/"];

interface Props {
  role: "empresa" | "transportista";
  banner?: React.ReactNode;
  /** Cuenta con los dos roles: la barra lateral ofrece cambiar de rol. */
  isMultiRole?: boolean;
  children: React.ReactNode;
}

export function AppShell({ role, banner, isMultiRole, children }: Props) {
  const pathname = usePathname();
  const fullscreen = FULLSCREEN_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  if (fullscreen) {
    return <>{children}</>;
  }

  return (
    <>
      <SideNav role={role} isMultiRole={isMultiRole} />
      {/* En escritorio el contenido se corre a la derecha de la barra lateral (w-60). */}
      <div className="md:pl-60">
        {banner}
        <div className="pb-16 md:pb-0">{children}</div>
      </div>
      <BottomTabBar role={role} />
    </>
  );
}
