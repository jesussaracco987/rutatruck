import PushNotificationSetup from "./transportista/_components/PushNotificationSetup";
import { AppShell } from "@/app/_components/AppShell";
import { EventsProvider } from "@/app/_components/EventsProvider";
import NotificationRoleSwitch from "@/app/_components/NotificationRoleSwitch";
import { getSession } from "@/lib/dal";
import { db } from "@/lib/db";
import Link from "next/link";
import { esDisponibilidadVigente } from "@/lib/disponibilidad";
import { whereTransportistaDeLaCarga } from "@/lib/repositories/carga.repository";

async function DisponibleBanner() {
  const session = await getSession();
  if (!session) return null;
  const disp = await db.disponibilidadTransportista.findFirst({
    where: { transportistaId: session.userId, activo: true },
    select: { disponibleHoy: true, actualizadoEn: true, fecha: true },
  });
  if (!disp) return null;

  const vigente = esDisponibilidadVigente(disp);

  return (
    <Link
      href="/transportista/disponibilidad"
      className="flex items-center justify-center gap-2 py-2 text-xs font-semibold text-white"
      style={{ backgroundColor: vigente ? "#166534" : "#B45309" }}
    >
      <span
        className="w-2 h-2 rounded-full"
        style={{ backgroundColor: vigente ? "#86EFAC" : "#FDE68A" }}
      />
      {vigente
        ? "Estás marcado como Disponible · Tocar para gestionar"
        : "Tu disponibilidad venció · Tocá para reactivarla"}
    </Link>
  );
}

/**
 * Viaje en curso: mientras tenga una carga asignada sin marcar como entregada,
 * una barra fija lleva directo a la carga, al botón de cerrar el viaje. Sin
 * esto había que buscarla en Postulaciones y muchos viajes quedaban abiertos
 * hasta que los cerraba el cron.
 */
async function ViajeEnCursoBanner() {
  const session = await getSession();
  if (!session) return null;
  const enViaje = await db.carga.findMany({
    where: { estado: "ASIGNADA", ...whereTransportistaDeLaCarga(session.userId) },
    select: { id: true, origen: true, destino: true },
    orderBy: { fechaCarga: "asc" },
    take: 5,
  });
  if (enViaje.length === 0) return null;

  const [primera] = enViaje;
  const varias = enViaje.length > 1;
  return (
    <Link
      href={varias ? "/transportista/postulaciones" : `/transportista/cargas/${primera.id}#cerrar-viaje`}
      className="flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white"
      style={{ backgroundColor: "#1D4ED8" }}
    >
      <span className="w-2 h-2 rounded-full flex-shrink-0 animate-pulse" style={{ backgroundColor: "#93C5FD" }} />
      <span className="truncate">
        {varias
          ? `Tenés ${enViaje.length} viajes en curso · Tocá para verlos y marcarlos entregados`
          : `En viaje: ${primera.origen} → ${primera.destino} · Tocá al entregar`}
      </span>
    </Link>
  );
}

export default async function TransportistaGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  return (
    <EventsProvider vista="transportista">
      <PushNotificationSetup />
      <NotificationRoleSwitch />
      <AppShell role="transportista" isMultiRole={session?.role === "EMPRESA_TRANSPORTISTA"} banner={
          <>
            <ViajeEnCursoBanner />
            <DisponibleBanner />
          </>
        }>
        {children}
      </AppShell>
    </EventsProvider>
  );
}
