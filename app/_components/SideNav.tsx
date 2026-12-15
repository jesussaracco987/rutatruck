"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactElement } from "react";
import { logout } from "@/app/actions/auth";
import LogoClickCargo from "./LogoClickCargo";
import SwitchRoleButton from "./SwitchRoleButton";
import { TABS, TabBadges, tabIsActive, type Tab } from "./BottomTabBar";

function icono(d: string) {
  return function Icono(active: boolean): ReactElement {
    return (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={active ? 2.25 : 1.75} d={d} />
      </svg>
    );
  };
}
const HISTORIAL = "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z";
const CUENTA =
  "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065zM15 12a3 3 0 11-6 0 3 3 0 016 0z";

// En el celular estas dos van en el menú de arriba; en escritorio hay lugar.
const EXTRA: Record<"transportista" | "empresa", Tab[]> = {
  transportista: [
    { href: "/transportista/historial", label: "Historial", icon: icono(HISTORIAL) },
    { href: "/transportista/cuenta", label: "Mi cuenta", icon: icono(CUENTA) },
  ],
  empresa: [
    { href: "/empresa/historial", label: "Historial", icon: icono(HISTORIAL) },
    { href: "/empresa/cuenta", label: "Mi cuenta", icon: icono(CUENTA) },
  ],
};

/**
 * Navegación de escritorio: las mismas pestañas que la barra de abajo del
 * celular (con sus contadores), fija a la izquierda. Sin esto, en la web solo
 * quedaba el menú de cada página, que no tenía "Estoy disponible".
 */
export function SideNav({ role, isMultiRole }: { role: "transportista" | "empresa"; isMultiRole?: boolean }) {
  const pathname = usePathname();
  const items = [...TABS[role], ...EXTRA[role]];

  return (
    <aside
      className="hidden md:flex fixed inset-y-0 left-0 z-40 w-60 flex-col border-r"
      style={{ backgroundColor: "#0A1A1A", borderColor: "#1F3030" }}
    >
      <Link href={`/${role}/dashboard`} className="px-5 py-5">
        <LogoClickCargo size={38} />
      </Link>
      <p className="px-5 pb-2 text-[11px] font-semibold uppercase tracking-widest" style={{ color: "#6B9090" }}>
        {role === "transportista" ? "Transportista" : "Cliente"}
      </p>
      <nav className="flex flex-1 flex-col gap-1 px-3">
        {items.map((tab) => {
          const active = tabIsActive(tab.href, pathname);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors hover:bg-white/5"
              style={{
                color: active ? "#4ADE80" : "#C4DCDC",
                backgroundColor: active ? "rgba(74, 222, 128, 0.1)" : undefined,
              }}
            >
              <span className="relative">
                {tab.icon(active)}
                <TabBadges tab={tab} />
              </span>
              {tab.largo ?? tab.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t px-3 py-3" style={{ borderColor: "#1F3030" }}>
        {isMultiRole && (
          <SwitchRoleButton
            toRole={role === "empresa" ? "transportista" : "empresa"}
            className="w-full cursor-pointer rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors hover:bg-white/5"
            style={{ color: "#4ADE80" }}
          >
            {role === "empresa" ? "↔ Cambiar a transportista" : "↔ Cambiar a cliente"}
          </SwitchRoleButton>
        )}
        <form action={logout}>
          <button
            type="submit"
            className="w-full cursor-pointer rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-white/5"
            style={{ color: "#6B7280" }}
          >
            Cerrar sesión
          </button>
        </form>
      </div>
    </aside>
  );
}
