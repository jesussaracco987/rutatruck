import { formatFechaDia, formatHora } from "@/lib/fechas";
import { formatPrecioOferta } from "@/lib/precio";
import type { CSSProperties } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import SeleccionarButton from "./_components/SeleccionarButton";
import CerrarConvocatoriaButton from "./_components/CerrarConvocatoriaButton";
import EditarCargaPanel from "./_components/EditarCargaPanel";
import ConfirmarCompletadoButton from "./_components/ConfirmarCompletadoButton";
import AbrirDisputaEmpresaButton from "./_components/AbrirDisputaEmpresaButton";
import ReintentarPagoButton from "./_components/ReintentarPagoButton";
import CancelarCargaButton from "./_components/CancelarCargaButton";
import ReactivarCargaButton from "./_components/ReactivarCargaButton";
import RepetirCargaButton from "./_components/RepetirCargaButton";
import AceptarVariasPanel from "./_components/AceptarVariasPanel";
import MensajeATodosForm from "./_components/MensajeATodosForm";
import CompartirCargaButton from "@/app/_components/CompartirCargaButton";
import { rutaCargaParaTransportistas, textoCompartirCarga } from "@/lib/compartir-carga";
import NotificacionBellEmpresa from "../../_components/NotificacionBellEmpresa";
import { HamburgerMenu } from "@/app/_components/HamburgerMenu";
import { AutoRefresh } from "@/app/_components/AutoRefresh";
import LogoClickCargo from "@/app/_components/LogoClickCargo";
import RatingChip from "@/app/_components/RatingChip";
import BadgeVerificado from "@/app/_components/BadgeVerificado";
import ResenaForm from "@/app/_components/ResenaForm";
import { findResenasEscritasEnCarga } from "@/lib/repositories/resena.repository";
import { DIAS_GRACIA_CANCELADA, DIAS_EN_CONFIRMACION_ABANDONADA } from "@/lib/plazos";
import { esMatchConfirmado, chatPrevioHabilitado } from "@/lib/match";
import { findTransportistasConViajeDePaso } from "@/lib/repositories/disponibilidad.repository";
import { TIPO_CARGA_LABELS } from "@/lib/tipos-carga";
import ProximoPaso, { BotonPaso } from "./_components/ProximoPaso";

const ESTADO_LABELS: Record<string, { label: string; badgeStyle: CSSProperties }> = {
  PENDIENTE_PAGO: { label: "Pago pendiente", badgeStyle: { backgroundColor: "#FEF9C3", color: "#A16207", border: "1px solid #FEF08A" } },
  ACTIVA: { label: "Activa", badgeStyle: { backgroundColor: "#DCFCE7", color: "#15803D", border: "1px solid #BBF7D0" } },
  PENDIENTE_PAGO_TRANSPORTISTA: { label: "Esperando pago", badgeStyle: { backgroundColor: "#FEF9C3", color: "#A16207", border: "1px solid #FEF08A" } },
  ASIGNADA: { label: "Asignada", badgeStyle: { backgroundColor: "#DBEAFE", color: "#1D4ED8", border: "1px solid #BFDBFE" } },
  EN_CONFIRMACION: { label: "Esperando confirmación", badgeStyle: { backgroundColor: "#FFEDD5", color: "#C2410C", border: "1px solid #FED7AA" } },
  FINALIZADA: { label: "Finalizada", badgeStyle: { backgroundColor: "#F3F4F6", color: "#4B5563", border: "1px solid #E5E7EB" } },
  CANCELADA: { label: "Cancelada", badgeStyle: { backgroundColor: "#FEE2E2", color: "#B91C1C", border: "1px solid #FECACA" } },
  DISPUTA: { label: "En disputa", badgeStyle: { backgroundColor: "#F3E8FF", color: "#7E22CE", border: "1px solid #E9D5FF" } },
};

function toDateInput(date: Date | null): string {
  if (!date) return "";
  return date.toISOString().split("T")[0];
}

/** Días que faltan para que se cumpla un plazo de `dias` contado desde `desde`. */
function diasHasta(desde: Date, dias: number): number {
  const vence = desde.getTime() + dias * 24 * 60 * 60 * 1000;
  return Math.max(0, Math.ceil((vence - Date.now()) / (24 * 60 * 60 * 1000)));
}

export default async function CargaDetallePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await verifySession();
  const { id } = await params;
  const { error } = await searchParams;

  const cargaId = parseInt(id);
  if (isNaN(cargaId)) redirect("/empresa/cargas");

  const carga = await db.carga.findUnique({
    where: { id: cargaId, empresaId: session.userId },
    include: {
      postulaciones: {
        include: {
          transportista: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              emailVerified: true,
              ratingPromedio: true,
              ratingCantidad: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!carga) redirect("/empresa/cargas");

  const resenasEscritas = await findResenasEscritasEnCarga(cargaId, session.userId);
  const yaCalifique = new Set(resenasEscritas.map((r) => r.destinatarioId));

  // Mark new postulaciones as seen by empresa
  await db.postulacion.updateMany({
    where: { cargaId, estado: "PENDIENTE", vistaEmpresa: false },
    data: { vistaEmpresa: true },
  });

  const estado = ESTADO_LABELS[carga.estado] ?? {
    label: carga.estado,
    badgeStyle: { backgroundColor: "#F3F4F6", color: "#4B5563", border: "1px solid #E5E7EB" },
  };

  // Los asignados salen de las postulaciones ACEPTADA, no del escalar
  // transportistaAsignadoId: cuando la convocatoria la cubren varios
  // transportistas, ese campo solo guarda a uno.
  const asignados = carga.postulaciones
    .filter((p) => p.estado === "ACEPTADA")
    .map((p) => {
      // Contacto y chat se habilitan juntos, recién con el match pago. Es por
      // transportista: en una convocatoria cada uno paga su comisión.
      const confirmado = esMatchConfirmado(p);
      return {
      postulacionId: p.id,
      id: p.transportista.id,
      name: p.transportista.name,
      confirmado,
      email: confirmado ? (p.contactoEmail ?? p.transportista.email) : null,
      phone: confirmado ? (p.contactoTelefono ?? p.transportista.phone) : null,
      camionesCubiertos: p.camionesCubiertos ?? 1,
      emailVerified: p.transportista.emailVerified,
      ratingPromedio: p.transportista.ratingPromedio,
      ratingCantidad: p.transportista.ratingCantidad,
      // Miembro de un grupo: no tiene chat propio, habla en el del líder.
      esMiembro: p.grupoLiderId !== null,
      };
    });
  const sinPagar = asignados.filter((t) => !t.confirmado);

  // Postulaciones grupales: miembros de cada líder, en orden de llegada.
  const miembrosDe = new Map<number, typeof carga.postulaciones>();
  for (const p of carga.postulaciones) {
    if (p.grupoLiderId === null) continue;
    miembrosDe.set(p.grupoLiderId, [...(miembrosDe.get(p.grupoLiderId) ?? []), p]);
  }
  const miembrosAceptados = (liderId: number) =>
    (miembrosDe.get(liderId) ?? []).filter((m) => m.estado === "ACEPTADA" && esMatchConfirmado(m)).length;

  // Hilos con chat habilitado (uno por grupo): los que reciben el "mensaje a todos".
  const conChat = asignados.filter((t) => t.confirmado && !t.esMiembro);

  // Para aceptar varias a la vez (convocatorias de muchos camiones). Un grupo
  // es una sola opción: se acepta con todos sus pendientes.
  const pendientes = carga.postulaciones
    .filter((p) => p.grupoLiderId === null)
    .map((p) => {
      const grupo = [p, ...(miembrosDe.get(p.id) ?? [])].filter((x) => x.estado === "PENDIENTE");
      return {
        id: p.id,
        ids: grupo.map((x) => x.id),
        nombre: grupo.length > 1 || (miembrosDe.get(p.id)?.length ?? 0) > 0
          ? `Grupo de ${p.transportista.name} (${grupo.length} pendientes)`
          : p.transportista.name,
        camiones: grupo.reduce((s, x) => s + (x.camionesCubiertos ?? 1), 0),
        rating: p.transportista.ratingCantidad > 0 ? p.transportista.ratingPromedio : null,
        verificado: p.transportista.emailVerified,
      };
    })
    .filter((u) => u.ids.length > 0);
  const faltan = carga.cantidadCamiones - asignados.reduce((s, t) => s + t.camionesCubiertos, 0);

  // Consulta previa por chat con cada postulante (ver lib/match.ts).
  const chatPrevio = chatPrevioHabilitado() && carga.estado === "ACTIVA";

  // Transportistas con un viaje anunciado al que esta carga le queda de paso:
  // son los mismos que recibieron el aviso "Te queda de paso" al publicarla.
  const viajesDePaso =
    carga.estado === "ACTIVA" && !carga.esPrivada
      ? (await findTransportistasConViajeDePaso(carga)).length
      : 0;

  const puedeEditar = carga.estado === "ACTIVA";
  const puedeCancelar = carga.estado === "ACTIVA";
  const puedeDisputa = carga.estado === "ASIGNADA" || carga.estado === "EN_CONFIRMACION";
  const puedeCalificar = carga.estado === "FINALIZADA" && asignados.length > 0;

  // Una CANCELADA vive DIAS_GRACIA_CANCELADA días desde su updatedAt (el
  // momento en que se canceló) y después la purga el cron. Mientras dura esa
  // ventana la empresa puede devolverla al ruedo con una fecha nueva.
  // Una cancelada sin pagar no se puede reactivar: volvería a ACTIVA sin pasar
  // por el checkout. Para esas el camino es "Repetir carga".
  const estaCancelada = carga.estado === "CANCELADA" && carga.disputaAbiertaPor === null;
  const puedeReactivar = estaCancelada && carga.pagado;
  const diasParaBorrado = diasHasta(carga.updatedAt, DIAS_GRACIA_CANCELADA);

  // Mismo reloj del lado de EN_CONFIRMACION: pasado el plazo, el cron
  // cerrar-viajes-abandonados la finaliza sin la confirmación de la empresa.
  const diasParaCierreAutomatico = diasHasta(
    carga.updatedAt,
    DIAS_EN_CONFIRMACION_ABANDONADA,
  );

  const nombres = asignados.map((t) => t.name).join(", ") || "El transportista";
  const sinCalificar = asignados.filter((t) => !yaCalifique.has(t.id));
  const postulacionesPendientes = pendientes.length;

  /** Estado de la carga, qué pasa ahora y un solo botón principal. */
  function proximoPaso() {
    switch (carga!.estado) {
      case "PENDIENTE_PAGO":
        return (
          <ProximoPaso
            tono="accion"
            etiqueta="Te toca a vos"
            titulo="Falta pagar la publicación"
            accion={<ReintentarPagoButton cargaId={cargaId} />}
            secundaria={<CancelarCargaButton cargaId={cargaId} />}
          >
            <p>Cuando se acredite el pago, la carga se publica y les avisamos a los transportistas de la zona.</p>
          </ProximoPaso>
        );

      case "ACTIVA":
        if (carga!.esPrivada) {
          return (
            <ProximoPaso tono="espera" etiqueta="Oferta directa" titulo="Esperando que el transportista responda">
              <p>Te avisamos apenas acepte o rechace tu oferta.</p>
            </ProximoPaso>
          );
        }
        if (postulacionesPendientes > 0) {
          return (
            <ProximoPaso
              tono="accion"
              etiqueta="Te toca a vos"
              titulo={
                postulacionesPendientes === 1
                  ? "Tenés una postulación: elegí si te sirve"
                  : `Tenés ${postulacionesPendientes} postulaciones: elegí transportista`
              }
              accion={<BotonPaso href="#postulaciones">Ver postulaciones</BotonPaso>}
            >
              <p>
                Compará precio y calificación{chatPrevio ? ", y si tenés dudas escribiles por el chat antes de elegir" : ""}.
              </p>
              {asignados.length > 0 && faltan > 0 && (
                <p>
                  Ya elegiste a {nombres}. Faltan {faltan} {faltan === 1 ? "vehículo" : "vehículos"}.
                </p>
              )}
            </ProximoPaso>
          );
        }
        if (asignados.length > 0 && faltan > 0) {
          return (
            <ProximoPaso
              tono="espera"
              etiqueta="Buscando vehículos"
              titulo={`Faltan ${faltan} ${faltan === 1 ? "vehículo" : "vehículos"}`}
              accion={<CerrarConvocatoriaButton cargaId={cargaId} />}
            >
              <p>Ya elegiste a {nombres}. Si te alcanza con ellos, cerrá la convocatoria; si no, esperá más postulaciones.</p>
            </ProximoPaso>
          );
        }
        return (
          <ProximoPaso
            tono="espera"
            etiqueta="Publicada"
            titulo="Esperando postulaciones"
            accion={<CompartirCargaButton ruta={rutaCargaParaTransportistas(cargaId)} texto={textoCompartirCarga(carga!)} />}
          >
            <p>Les avisamos a los transportistas de la zona. Cuando alguien se postule te llega una notificación y un email.</p>
            <p>Para recibir más, compartila en tus grupos o con transportistas que conozcas.</p>
          </ProximoPaso>
        );

      case "PENDIENTE_PAGO_TRANSPORTISTA":
        return (
          <ProximoPaso tono="espera" etiqueta="Casi listo" titulo={`Esperando que ${sinPagar.map((t) => t.name).join(", ") || nombres} confirme el viaje`}>
            {carga!.transportistaPagoDeadline && (
              <p>
                Tiene hasta las{" "}
                {carga!.transportistaPagoDeadline.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Buenos_Aires" })} del{" "}
                {carga!.transportistaPagoDeadline.toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })} para pagar la comisión. Si no paga,
                la carga vuelve a estar disponible para que elijas a otro.
              </p>
            )}
          </ProximoPaso>
        );

      case "ASIGNADA":
        return (
          <ProximoPaso
            tono="espera"
            etiqueta="En viaje"
            titulo={`${nombres} ${asignados.length > 1 ? "llevan" : "lleva"} tu carga`}
            accion={
              conChat[0] ? (
                <BotonPaso href={`/empresa/conversaciones/${conChat[0].postulacionId}`}>Abrir chat con {conChat[0].name}</BotonPaso>
              ) : undefined
            }
            secundaria={
              <a href="#problema" className="underline underline-offset-2" style={{ color: "#1E40AF" }}>
                ¿Algún problema con el viaje?
              </a>
            }
          >
            <p>Cuando la entregue, la marca como entregada y te avisamos para que confirmes.</p>
          </ProximoPaso>
        );

      case "EN_CONFIRMACION":
        return (
          <ProximoPaso
            tono="accion"
            etiqueta="Te toca a vos"
            titulo={`${nombres} marcó la carga como entregada`}
            accion={<ConfirmarCompletadoButton cargaId={cargaId} />}
            secundaria={
              <a href="#problema" className="underline underline-offset-2" style={{ color: "#9A3412" }}>
                No llegó bien: abrir una disputa
              </a>
            }
          >
            <p>Si llegó bien, confirmá la entrega. Después vas a poder calificarlo.</p>
            <p>
              {diasParaCierreAutomatico > 0
                ? `Si no respondés, se cierra sola en ${diasParaCierreAutomatico} ${diasParaCierreAutomatico === 1 ? "día" : "días"}.`
                : "Si no respondés, se cierra sola en las próximas horas."}
            </p>
          </ProximoPaso>
        );

      case "FINALIZADA":
        return (
          <ProximoPaso
            tono={sinCalificar.length > 0 ? "accion" : "ok"}
            etiqueta={sinCalificar.length > 0 ? "Finalizada · Te falta calificar" : "Finalizada"}
            titulo={`La llevó ${nombres}`}
            accion={
              sinCalificar.length > 0 ? (
                <BotonPaso href="#calificar">
                  Calificar a {sinCalificar.length === 1 ? sinCalificar[0].name : "los transportistas"}
                </BotonPaso>
              ) : undefined
            }
          >
            {carga!.finalizadaEn && <p>Entrega confirmada el {carga!.finalizadaEn.toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })}.</p>}
            {resenasEscritas.map((r) => (
              <p key={r.id}>
                Tu calificación a {asignados.find((t) => t.id === r.destinatarioId)?.name ?? "el transportista"}:{" "}
                <strong>★ {r.promedio.toLocaleString("es-AR", { maximumFractionDigits: 1 })}</strong>
              </p>
            ))}
          </ProximoPaso>
        );

      case "CANCELADA":
        return (
          <ProximoPaso
            tono="alerta"
            etiqueta="Cancelada"
            titulo={carga!.disputaAbiertaPor ? "Se canceló después de la disputa" : "Esta carga está cancelada"}
            accion={puedeReactivar ? <ReactivarCargaButton cargaId={cargaId} /> : undefined}
          >
            {estaCancelada && (
              <p>
                {diasParaBorrado > 0
                  ? `Se elimina en ${diasParaBorrado} ${diasParaBorrado === 1 ? "día" : "días"}. `
                  : "Se elimina en las próximas horas. "}
                {puedeReactivar
                  ? "Reactivala con una fecha nueva si querés volver a publicarla."
                  : "Para publicarla de nuevo usá “Repetir carga”, abajo."}
              </p>
            )}
          </ProximoPaso>
        );

      case "DISPUTA":
        return (
          <ProximoPaso tono="alerta" etiqueta="En disputa" titulo={`Disputa abierta por ${carga!.disputaAbiertaPor === "EMPRESA" ? "vos" : "el transportista"}`}>
            {carga!.disputaDescripcion && <p>“{carga!.disputaDescripcion}”</p>}
            <p>El equipo de ClickCargo la está revisando y les va a escribir a los dos.</p>
          </ProximoPaso>
        );

      default:
        return null;
    }
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: "#F2F5F5" }}>
      <AutoRefresh url={`/api/cargas/${carga.id}/estado`} />
      <header
        className="px-6 py-4 flex items-center justify-between border-b"
        style={{ backgroundColor: "#0A1A1A", borderColor: "#E2E8E8" }}
      >
        <Link href="/empresa/dashboard">
          <LogoClickCargo />
        </Link>
        <div className="flex items-center gap-2">
          <NotificacionBellEmpresa />
          <HamburgerMenu role="empresa" isMultiRole={session.role === "EMPRESA_TRANSPORTISTA"} />
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-10">
        <div className="mb-6">
          <Link
            href="/empresa/cargas"
            className="inline-flex items-center gap-2 mb-4 font-semibold text-sm transition-colors hover:opacity-80"
            style={{ color: "var(--primary)" }}
          >
            <span className="flex items-center justify-center w-8 h-8 rounded-full border-2" style={{ borderColor: "var(--primary)" }}>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" />
              </svg>
            </span>
            Mis cargas
          </Link>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-3xl font-bold text-gray-900">{carga.titulo}</h1>
            <span className="text-xs font-medium px-2 py-0.5 rounded-full" style={estado.badgeStyle}>
              {estado.label}
            </span>
          </div>
          <p className="mt-1.5 text-base" style={{ color: "#374151" }}>
            {carga.origen} <span style={{ color: "var(--primary)" }}>→</span> {carga.destino}
          </p>
        </div>

        {error === "pago_cancelado" && (
          <div className="mb-6 bg-yellow-500/10 border border-yellow-500/30 rounded-xl px-4 py-3">
            <p className="text-sm text-yellow-300">
              El pago fue cancelado. Podés intentarlo nuevamente.
            </p>
          </div>
        )}

        {error === "pago_pendiente" && carga.estado === "PENDIENTE_PAGO" && (
          <div className="mb-6 bg-yellow-500/10 border border-yellow-500/30 rounded-xl px-4 py-3">
            <p className="text-sm text-yellow-300">
              Tu pago todavía no figura como acreditado. Cuando Mercado Pago lo apruebe, la carga se publica sola; no hace falta pagar de nuevo.
            </p>
          </div>
        )}

        {proximoPaso()}

        <div
          className="rounded-xl border p-6 mb-6"
          style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8E8" }}
        >
          <h2 className="font-medium text-gray-900 mb-4">Datos de la carga</h2>
          <div className="space-y-2">
            {[
              ["Tipo de carga", TIPO_CARGA_LABELS[carga.tipoCarga] ?? carga.tipoCarga],
              carga.tipoCargaDetalle ? ["Especificación", carga.tipoCargaDetalle] : null,
              carga.peso !== null ? [carga.pesoUnidad === "kg" ? "kg" : carga.pesoUnidad === "bulto" ? "Bulto" : "Tonelada", `${carga.peso} ${carga.pesoUnidad === "kg" ? "kg" : carga.pesoUnidad === "bulto" ? "bultos" : "tn"}`] : null,
              ["Presupuesto", carga.presupuesto !== null ? `$${carga.presupuesto.toLocaleString("es-AR")}` : "A acordar"],
              ["Fecha de carga", formatFechaDia(carga.fechaCarga) + (formatHora(carga.horaCarga) ? ` · ${formatHora(carga.horaCarga)}` : "")],
              carga.fechaCupo
                ? ["Fecha de entrega", formatFechaDia(carga.fechaCupo)]
                : null,
              carga.preferenciaCamion ? ["Preferencia de camión", carga.preferenciaCamion] : null,
              carga.descripcion ? ["Descripción", carga.descripcion] : null,
            ]
              .filter((item): item is string[] => Array.isArray(item))
              .map(([label, value]) => (
                <div
                  key={label}
                  className="flex justify-between py-1.5 border-b last:border-0"
                  style={{ borderColor: "#E2E8E8" }}
                >
                  <span className="text-sm" style={{ color: "#374151" }}>{label}</span>
                  <span className="text-sm font-medium text-gray-900 text-right max-w-[60%]">{value}</span>
                </div>
              ))}
          </div>
        </div>

        {asignados.length > 0 && (
          <div
            className="rounded-xl border p-6 mb-6"
            style={{ backgroundColor: "#FFFFFF", borderColor: "var(--primary-20)" }}
          >
            <h2 className="font-medium text-gray-900 mb-3">
              {asignados.length === 1 ? "Transportista asignado" : `Transportistas asignados (${asignados.length})`}
            </h2>
            {asignados.map((t) => (
              <div key={t.id} className="mb-3 last:mb-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Link
                    href={`/perfil/${t.id}`}
                    className="font-medium text-gray-900 underline decoration-dotted underline-offset-4 hover:opacity-70"
                  >
                    {t.name}
                  </Link>
                  <RatingChip promedio={t.ratingPromedio} cantidad={t.ratingCantidad} />
                  <BadgeVerificado verificado={t.emailVerified} />
                  {t.camionesCubiertos > 1 && (
                    <span className="text-xs font-medium px-2 py-0.5 rounded-full" style={{ backgroundColor: "#E0F2FE", color: "#0369A1" }}>
                      {t.camionesCubiertos} camiones
                    </span>
                  )}
                </div>
                {t.confirmado ? (
                  <>
                    <p className="text-sm mt-0.5" style={{ color: "#374151" }}>{t.email}</p>
                    {t.phone && (
                      <p className="text-sm" style={{ color: "#374151" }}>{t.phone}</p>
                    )}
                  </>
                ) : (
                  <p className="text-sm mt-0.5" style={{ color: "#6B7280" }}>
                    Los datos de contacto y el chat se habilitan cuando pague la comisión.
                  </p>
                )}
              </div>
            ))}
            {/* Un hilo por transportista: en una convocatoria de varios camiones
                cada uno tiene su conversación aparte con la empresa. Un grupo
                tiene un solo hilo, el del líder, donde están todos. */}
            {conChat.map((t) => (
              <Link
                key={t.postulacionId}
                href={`/empresa/conversaciones/${t.postulacionId}`}
                className="mt-4 flex items-center gap-4 rounded-xl border p-4 transition-colors hover:border-[var(--primary-27)]"
                style={{ backgroundColor: "var(--primary-5)", borderColor: "var(--primary-20)" }}
              >
                <span
                  className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: "var(--primary-13)" }}
                >
                  <svg className="w-5 h-5" fill="none" stroke="var(--primary)" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate" style={{ color: "var(--primary)" }}>
                    {miembrosAceptados(t.postulacionId) > 0
                      ? `Chat del grupo de ${t.name} (${miembrosAceptados(t.postulacionId) + 1})`
                      : `Chat con ${t.name}`}
                  </p>
                  <p className="text-sm mt-0.5" style={{ color: "#374151" }}>
                    Coordiná los detalles del viaje desde la app
                  </p>
                </div>
                <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="var(--primary)" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            ))}
            {conChat.length >= 2 && <MensajeATodosForm cargaId={carga.id} cantidad={conChat.length} />}
          </div>
        )}

        <div
          id="postulaciones"
          className="rounded-xl border p-6 scroll-mt-6"
          style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8E8" }}
        >
          {/* Header con contador de camiones */}
          <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
            <div>
              <h2 className="font-medium text-gray-900">
                Postulaciones
                {carga.postulaciones.length > 0 && (
                  <span className="ml-2 text-sm font-normal" style={{ color: "#6B7280" }}>
                    ({carga.postulaciones.length})
                  </span>
                )}
              </h2>
              {carga.cantidadCamiones > 1 && (() => {
                const cubiertos = carga.postulaciones
                  .filter((p: any) => p.estado === "ACEPTADA")
                  .reduce((sum: number, p: any) => sum + (p.camionesCubiertos ?? 1), 0);
                const pct = Math.min(100, Math.round((cubiertos / carga.cantidadCamiones) * 100));
                return (
                  <div className="mt-2">
                    <p className="text-sm mb-1.5" style={{ color: cubiertos >= carga.cantidadCamiones ? "var(--primary)" : "#374151" }}>
                      <span className="font-semibold">{cubiertos}</span> de{" "}
                      <span className="font-semibold">{carga.cantidadCamiones}</span> vehículos cubiertos
                    </p>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "#E2E8E8", width: "160px" }}>
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${pct}%`, backgroundColor: cubiertos >= carga.cantidadCamiones ? "var(--primary)" : "#F59E0B" }}
                      />
                    </div>
                  </div>
                );
              })()}
            </div>
            {carga.estado === "ACTIVA" && carga.postulaciones.some((p: any) => p.estado === "ACEPTADA") && (
              <CerrarConvocatoriaButton cargaId={carga.id} />
            )}
          </div>

          {carga.estado === "ACTIVA" && !carga.esPrivada && carga.postulaciones.length > 0 && (
            <div className="mb-4">
              <p className="text-xs mb-2" style={{ color: "#6B7280" }}>
                Compartila en tus grupos o con transportistas que conozcas: se postulan desde el link.
              </p>
              <CompartirCargaButton ruta={rutaCargaParaTransportistas(carga.id)} texto={textoCompartirCarga(carga)} />
            </div>
          )}

          {carga.estado === "ACTIVA" && carga.cantidadCamiones > 1 && pendientes.length >= 2 && faltan > 0 && (
            <AceptarVariasPanel cargaId={carga.id} pendientes={pendientes} faltan={faltan} />
          )}

          {viajesDePaso > 0 && (
            <div
              className="rounded-xl border px-4 py-3 mb-4 flex items-start gap-3"
              style={{ backgroundColor: "#E0F2FE", borderColor: "#BAE6FD" }}
            >
              <span aria-hidden="true">🚚</span>
              <p className="text-sm" style={{ color: "#075985" }}>
                <span className="font-semibold">
                  {viajesDePaso === 1
                    ? "1 transportista ya hace este viaje"
                    : `${viajesDePaso} transportistas ya hacen este viaje`}
                </span>{" "}
                en una fecha cercana. Les avisamos que tu carga les queda de paso.{" "}
                <Link href="/empresa/transportistas" className="font-semibold underline underline-offset-2">
                  Ver en el mapa
                </Link>
              </p>
            </div>
          )}

          {carga.postulaciones.length === 0 ? (
            <p className="text-sm text-center py-6" style={{ color: "#6B7280" }}>
              Todavía no hay postulaciones para esta carga.
            </p>
          ) : (
            <div className="space-y-3">
              {/* Los miembros de un grupo se muestran dentro de la tarjeta de su líder. */}
              {carga.postulaciones.filter((p) => p.grupoLiderId === null).map((p: any) => {
                const miembros = miembrosDe.get(p.id) ?? [];
                const pendientesUnidad = [p, ...miembros].filter((x) => x.estado === "PENDIENTE");
                return (
                <div
                  key={p.id}
                  className={`rounded-xl border p-4 ${p.estado === "RECHAZADA" ? "opacity-50" : ""}`}
                  style={{
                    borderColor: p.estado === "ACEPTADA" ? "var(--primary-20)" : "#E2E8E8",
                    backgroundColor: p.estado === "ACEPTADA" ? "var(--primary-5)" : "#FAFAFA",
                  }}
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Link
                            href={`/perfil/${p.transportista.id}`}
                            className="font-medium text-gray-900 underline decoration-dotted underline-offset-4 hover:opacity-70"
                          >
                            {p.transportista.name}
                          </Link>
                          <RatingChip
                            promedio={p.transportista.ratingPromedio}
                            cantidad={p.transportista.ratingCantidad}
                          />
                          <BadgeVerificado verificado={p.transportista.emailVerified} />
                          {p.camionesCubiertos > 1 && (
                            <span className="text-xs font-medium px-2 py-0.5 rounded-full" style={{ backgroundColor: "#E0F2FE", color: "#0369A1" }}>
                              {p.camionesCubiertos} vehículos
                            </span>
                          )}
                          {miembros.length > 0 && (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#EDE9FE", color: "#6D28D9" }}>
                              Grupo de {miembros.length + 1} · {[p, ...miembros].reduce((s, x) => s + (x.camionesCubiertos ?? 1), 0)} vehículos
                            </span>
                          )}
                          {p.precioOfrecido != null && (
                            <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "var(--primary-10)", color: "var(--primary)" }}>
                              {formatPrecioOferta(p.precioOfrecido, carga)}
                            </span>
                          )}
                          {p.horaPropuesta && (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#FEF3C7", color: "#92400E" }}>
                              Carga a las {formatHora(p.horaPropuesta)}
                            </span>
                          )}
                        </div>
                        {/* El contacto de los aceptados se muestra arriba, en
                            "Transportista asignado", una vez confirmado el viaje. */}
                        {p.estado === "PENDIENTE" && (
                          <p className="text-xs mt-0.5" style={{ color: "#6B7280" }}>
                            {chatPrevio
                              ? "Podés escribirle antes de elegir. Sus datos de contacto aparecen cuando lo selecciones."
                              : "Vas a ver sus datos de contacto cuando lo selecciones."}
                          </p>
                        )}
                        {p.mensaje && (
                          <p className="text-sm mt-2 italic" style={{ color: "#6B7280" }}>
                            "{p.mensaje}"
                          </p>
                        )}
                        <p className="text-xs mt-1" style={{ color: "#9CA3AF" }}>
                          Postulado el {p.createdAt.toLocaleDateString("es-AR")}
                        </p>
                      </div>
                      <div className="flex-shrink-0">
                        {p.estado === "ACEPTADA" && (
                          <span className="text-xs font-semibold px-2.5 py-1 rounded-full" style={{ backgroundColor: "var(--primary-13)", color: "var(--primary)" }}>
                            ✓ Aceptado
                          </span>
                        )}
                        {p.estado === "RECHAZADA" && (
                          <span className="text-xs font-medium px-2 py-1 rounded-full" style={{ backgroundColor: "#F3F4F6", color: "#9CA3AF" }}>
                            No seleccionado
                          </span>
                        )}
                      </div>
                    </div>
                    {miembros.length > 0 && (
                      <ul className="rounded-lg border divide-y text-sm" style={{ borderColor: "#E2E8E8", backgroundColor: "#FFFFFF" }}>
                        {miembros.map((m) => (
                          <li key={m.id} className="flex items-center justify-between gap-2 px-3 py-2">
                            <span className="flex items-center gap-2 min-w-0">
                              <Link href={`/perfil/${m.transportista.id}`} className="truncate text-gray-900 underline decoration-dotted underline-offset-4 hover:opacity-70">
                                {m.transportista.name}
                              </Link>
                              <RatingChip promedio={m.transportista.ratingPromedio} cantidad={m.transportista.ratingCantidad} />
                              <BadgeVerificado verificado={m.transportista.emailVerified} />
                            </span>
                            <span className="flex-shrink-0 text-xs" style={{ color: "#6B7280" }}>
                              {(m.camionesCubiertos ?? 1) > 1 ? `${m.camionesCubiertos} vehículos · ` : ""}
                              {m.estado === "ACEPTADA" ? "aceptado" : m.estado === "RECHAZADA" ? "no seleccionado" : "pendiente"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {chatPrevio && p.estado === "PENDIENTE" && (
                      <Link
                        href={`/empresa/conversaciones/${p.id}`}
                        className="flex items-center justify-center gap-2 w-full rounded-xl border px-4 py-2.5 text-sm font-semibold transition-opacity hover:opacity-80"
                        style={{ borderColor: "var(--primary-20)", color: "var(--primary)", backgroundColor: "#FFFFFF" }}
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                        </svg>
                        Chatear con {p.transportista.name.split(" ")[0]}
                      </Link>
                    )}
                    {/* Un grupo se acepta entero: el líder y los miembros que estén pendientes. */}
                    {pendientesUnidad.length > 0 && carga.estado === "ACTIVA" && (
                      <SeleccionarButton
                        cargaId={carga.id}
                        postulacionIds={pendientesUnidad.map((x) => x.id)}
                        transportistaNombre={miembros.length > 0 ? `el grupo de ${p.transportista.name}` : p.transportista.name}
                        camionesCubiertos={pendientesUnidad.reduce((s, x) => s + (x.camionesCubiertos ?? 1), 0)}
                        cantidadCamionesTotal={carga.cantidadCamiones}
                      />
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
        {puedeCalificar && (
          <div
            id="calificar"
            className="rounded-xl border p-6 mt-6 scroll-mt-6"
            style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8E8" }}
          >
            <h2 className="font-medium text-gray-900 mb-1">Calificá el viaje</h2>
            <p className="text-sm mb-4" style={{ color: "#6B7280" }}>
              Tu calificación ayuda a que otros sepan con quién están tratando.
            </p>
            <div className="space-y-4">
              {asignados.map((t) =>
                yaCalifique.has(t.id) ? (
                  <div
                    key={t.id}
                    className="rounded-xl border px-4 py-3"
                    style={{ backgroundColor: "var(--primary-5)", borderColor: "var(--primary-20)" }}
                  >
                    <p className="text-sm font-medium" style={{ color: "var(--primary)" }}>
                      Ya calificaste a {t.name}
                    </p>
                  </div>
                ) : (
                  <ResenaForm
                    key={t.id}
                    cargaId={carga.id}
                    destinatarioId={t.id}
                    destinatarioNombre={t.name}
                    tipo="A_TRANSPORTISTA"
                  />
                ),
              )}
            </div>
          </div>
        )}

        <div
          className="rounded-xl border p-5 mt-6"
          style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8E8" }}
        >
          <h2 className="text-sm font-medium mb-3" style={{ color: "#6B7280" }}>Más opciones</h2>
          <div className="flex flex-wrap gap-3">
            {(puedeEditar || puedeCancelar) && (
              <EditarCargaPanel
                sinTransportista={carga.transportistaAsignadoId === null}
                carga={{
                  id: carga.id,
                  origen: carga.origen,
                  destino: carga.destino,
                  cantidadCamiones: carga.cantidadCamiones,
                  tipoCarga: carga.tipoCarga,
                  tipoCargaDetalle: carga.tipoCargaDetalle ?? null,
                  peso: carga.peso,
                  pesoUnidad: carga.pesoUnidad ?? null,
                  presupuesto: carga.presupuesto,
                  fechaCarga: toDateInput(carga.fechaCarga),
                  fechaCupo: toDateInput(carga.fechaCupo),
                  horaCarga: carga.horaCarga ?? null,
                  preferenciaCamion: carga.preferenciaCamion,
                  descripcion: carga.descripcion,
                  contactoNombre: carga.contactoNombre,
                  contactoTelefono: carga.contactoTelefono,
                  contactoEmail: carga.contactoEmail,
                }}
              />
            )}
            <RepetirCargaButton
              carga={{
                origen: carga.origen,
                origenLat: carga.origenLat,
                origenLng: carga.origenLng,
                destino: carga.destino,
                destinoLat: carga.destinoLat,
                destinoLng: carga.destinoLng,
                tipoCarga: carga.tipoCarga,
                tipoCargaDetalle: carga.tipoCargaDetalle ?? null,
                peso: carga.peso,
                pesoUnidad: carga.pesoUnidad ?? null,
                cantidadCamiones: carga.cantidadCamiones,
                presupuesto: carga.presupuesto,
                preferenciaCamion: carga.preferenciaCamion,
                descripcion: carga.descripcion,
                contactoNombre: carga.contactoNombre,
                contactoTelefono: carga.contactoTelefono,
                contactoEmail: carga.contactoEmail,
              }}
            />
          </div>
        </div>


        {puedeDisputa && (
          <div id="problema" className="mt-10 pt-6 border-t scroll-mt-6" style={{ borderColor: "#E2E8E8" }}>
            <p className="text-sm mb-3" style={{ color: "#9CA3AF" }}>¿Tuviste algún inconveniente?</p>
            <AbrirDisputaEmpresaButton cargaId={carga.id} />
          </div>
        )}
      </main>
    </div>
  );
}
