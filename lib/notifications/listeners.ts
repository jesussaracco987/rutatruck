import { after } from "next/server";
import { onUnaVez } from "@/lib/events/bus";
import {
  sendPushToEmpresasCercanas,
  sendPushToTransportistasCercanos,
  sendPushToUser,
  sendPushToUsers,
} from "@/lib/push";
import { db } from "@/lib/db";
import { findTransportistasConViajeDePaso } from "@/lib/repositories/disponibilidad.repository";
import { notifyEmpresa, notifyTransportista } from "@/lib/sse";
import { DIAS_EN_CONFIRMACION_ABANDONADA } from "@/lib/plazos";
import { getVehiculoLabel } from "@/lib/vehiculos";
import { etiquetaFecha } from "@/lib/disponibilidad";
import { emailCargaPublicada, emailNuevaCargaATransportistas, emailPrimeraPostulacion, emailViajeCompletado } from "./emails";

/**
 * Los listeners disparan trabajo async (push + SSE) sin bloquear la respuesta
 * HTTP. En Vercel, la función serverless puede congelarse apenas se envía la
 * respuesta, matando esas promesas a mitad de camino si no van dentro de
 * `after()` — por eso todo el trabajo de cada listener se agrupa en un único
 * `after()` en vez de quedar "fire-and-forget" suelto.
 */

function notificarCargaDisponibleCercana({
  cargaId,
  titulo,
  origen,
  destino,
  origenLat,
  origenLng,
  empresaId,
}: {
  cargaId: number;
  titulo: string;
  origen: string;
  destino: string;
  origenLat: number | null;
  origenLng: number | null;
  empresaId: string;
}) {
  // El título de una carga publicada ya es "origen → destino": repetirlo
  // duplicaba la ruta en el aviso. Solo se antepone si dice otra cosa.
  const ruta = `${origen} → ${destino}`;
  const body = titulo && titulo !== ruta ? `${titulo} · ${ruta}` : ruta;
  after(async () => {
    // Primero los que ya hacen ese viaje (comisionistas, vuelta vacía): reciben
    // un aviso más específico que "carga cerca" y quedan fuera del aviso por zona.
    let depaso: string[] = [];
    try {
      const carga = await db.carga.findUnique({
        where: { id: cargaId },
        select: { origenLat: true, origenLng: true, destinoLat: true, destinoLng: true, fechaCarga: true, empresaId: true },
      });
      if (carga) depaso = await findTransportistasConViajeDePaso(carga);
      await sendPushToUsers(depaso, {
        title: "Te queda de paso",
        body: `${body} · coincide con el viaje que anunciaste`,
        url: `/transportista/cargas/${cargaId}`,
      });
    } catch (err) {
      console.error("[listener] aviso de carga de paso falló:", err);
    }
    await sendPushToTransportistasCercanos(
      { title: "Nueva carga disponible", body, url: "/transportista/cargas" },
      origenLat,
      origenLng,
      empresaId,
      depaso,
    ).catch(() => {});
  });
}

function alPublicarCarga(carga: Parameters<typeof notificarCargaDisponibleCercana>[0] & { cargaId: number }) {
  notificarCargaDisponibleCercana(carga);
  after(() =>
    emailCargaPublicada(carga.cargaId).catch((err) =>
      console.error("[listener] email de carga publicada falló:", err),
    ),
  );
  after(() =>
    emailNuevaCargaATransportistas(carga.cargaId).catch((err) =>
      console.error("[listener] email de carga nueva a transportistas falló:", err),
    ),
  );
}

onUnaVez("pago.aprobado.publicacion", alPublicarCarga);
onUnaVez("carga.publicada", alPublicarCarga);

onUnaVez("postulacion.aceptada", ({ transportistaId, cargaId, titulo, convocatoriaCubierta }) => {
  console.log("[listener] postulacion.aceptada recibido", { transportistaId, cargaId });
  const body = convocatoriaCubierta
    ? `Sos el transportista asignado para "${titulo}". Iniciá una conversación con el cliente desde la app para coordinar.`
    : `Fuiste aceptado para "${titulo}". El cliente está coordinando los transportistas restantes.`;

  after(async () => {
    console.log("[listener] postulacion.aceptada after() ejecutando", { transportistaId });
    await Promise.allSettled([
      sendPushToUser(transportistaId, {
        title: "¡Fuiste seleccionado!",
        body,
        url: `/transportista/cargas/${cargaId}`,
      }),
      notifyTransportista(transportistaId),
    ]);
  });
});

onUnaVez("comision.requerida", ({ cargaId, titulo, transportistaIds, deadlineHoras }) => {
  after(async () => {
    await Promise.allSettled(
      transportistaIds.flatMap((transportistaId) => [
        sendPushToUser(transportistaId, {
          title: "¡Fuiste seleccionado!",
          body: `Tenés ${deadlineHoras} horas para pagar la comisión y confirmar el viaje "${titulo}".`,
          url: `/transportista/cargas/${cargaId}`,
        }),
        notifyTransportista(transportistaId),
      ]),
    );
  });
});

onUnaVez("oferta-privada.respondida", ({ empresaId, transportistaId, cargaId, titulo, accion, pagoPendiente }) => {
  after(async () => {
    await Promise.allSettled([
      accion === "aceptar"
        ? sendPushToUser(empresaId, {
            title: "¡Oferta aceptada!",
            body: pagoPendiente
              ? `El transportista aceptó tu oferta para "${titulo}". El viaje se confirma cuando pague la comisión.`
              : `El transportista aceptó tu oferta para "${titulo}". Iniciá una conversación desde la app para coordinar.`,
            url: `/empresa/cargas/${cargaId}`,
          })
        : sendPushToUser(empresaId, {
            title: "Oferta rechazada",
            body: `El transportista rechazó tu oferta para "${titulo}".`,
            url: `/empresa/cargas/${cargaId}`,
          }),
      notifyEmpresa(empresaId),
      notifyTransportista(transportistaId),
    ]);
  });
});

onUnaVez("carga.completada", ({ empresaId, cargaId, titulo, transportistaNombre }) => {
  const quien = transportistaNombre ?? "El transportista";
  after(async () => {
    await Promise.allSettled([
      sendPushToUser(empresaId, {
        title: "Carga entregada: confirmá",
        body: `${quien} marcó "${titulo}" como entregada. Confirmá o abrí una disputa: si no respondés en ${DIAS_EN_CONFIRMACION_ABANDONADA} días se cierra solo.`,
        url: `/empresa/cargas/${cargaId}`,
      }),
      notifyEmpresa(empresaId),
      // El push no le llega a quien no aceptó notificaciones o cambió de
      // celular, y esto pide una acción: va también por email.
      emailViajeCompletado(cargaId, quien).catch((err) =>
        console.error("[listener] email de viaje completado falló:", err),
      ),
    ]);
  });
});

onUnaVez("carga.confirmada", ({ cargaId, titulo, transportistaIds }) => {
  after(async () => {
    await Promise.allSettled(
      transportistaIds.flatMap((transportistaId) => [
        sendPushToUser(transportistaId, {
          title: "¡Entrega confirmada!",
          body: `El cliente confirmó la entrega de "${titulo}". Ya podés calificarlo.`,
          url: `/transportista/cargas/${cargaId}`,
        }),
        notifyTransportista(transportistaId),
      ]),
    );
  });
});

onUnaVez("postulacion.oferta_actualizada", ({ cargaId, empresaId, titulo, transportistaNombre, detalle }) => {
  after(async () => {
    await Promise.allSettled([
      sendPushToUser(empresaId, {
        title: "Oferta actualizada",
        body: `${transportistaNombre} actualizó su oferta para "${titulo}": ${detalle}`,
        url: `/empresa/cargas/${cargaId}`,
      }),
      notifyEmpresa(empresaId),
    ]);
  });
});

onUnaVez("convocatoria.cerrada", ({ cargaId, titulo, transportistaIds }) => {
  after(async () => {
    await Promise.allSettled(
      transportistaIds.flatMap((transportistaId) => [
        sendPushToUser(transportistaId, {
          title: "¡Convocatoria cerrada!",
          body: `Fuiste asignado para "${titulo}". Iniciá una conversación con el cliente desde la app para coordinar.`,
          url: `/transportista/cargas/${cargaId}`,
        }),
        notifyTransportista(transportistaId),
      ]),
    );
  });
});

onUnaVez("grupo.miembro_sumado", ({ liderId, cargaId, titulo, miembroNombre, camiones }) => {
  const vehiculos = camiones > 1 ? ` con ${camiones} vehículos` : "";
  after(async () => {
    await Promise.allSettled([
      sendPushToUser(liderId, {
        title: "Se sumó alguien a tu grupo",
        body: `${miembroNombre} se sumó${vehiculos} a tu postulación para "${titulo}".`,
        url: `/transportista/cargas/${cargaId}`,
      }),
      notifyTransportista(liderId),
    ]);
  });
});

onUnaVez("grupo.miembro_quitado", ({ miembroId, liderNombre, cargaId, titulo }) => {
  after(async () => {
    await Promise.allSettled([
      sendPushToUser(miembroId, {
        title: "Ya no estás en el grupo",
        body: `${liderNombre} te sacó de su grupo para "${titulo}". Si querés, podés postularte por tu cuenta.`,
        url: `/transportista/cargas/${cargaId}`,
      }),
      notifyTransportista(miembroId),
    ]);
  });
});

onUnaVez("grupo.lider_cambiado", ({ nuevoLiderId, miembroIds, cargaId, titulo }) => {
  after(async () => {
    await Promise.allSettled([
      sendPushToUser(nuevoLiderId, {
        title: "Ahora sos el líder del grupo",
        body: `El líder anterior quedó afuera de "${titulo}". El chat del grupo sigue con vos.`,
        url: `/transportista/cargas/${cargaId}`,
      }),
      notifyTransportista(nuevoLiderId),
      ...miembroIds.map((id) => notifyTransportista(id)),
    ]);
  });
});

onUnaVez("postulacion.creada", ({ cargaId, empresaId, titulo }) => {
  after(async () => {
    await Promise.allSettled([
      sendPushToUser(empresaId, {
        title: "Nueva postulación",
        body: `Un transportista se postuló a "${titulo}"`,
        url: `/empresa/cargas/${cargaId}`,
      }),
      notifyEmpresa(empresaId),
      emailPrimeraPostulacion(cargaId).catch((err) =>
        console.error("[listener] email de primera postulación falló:", err),
      ),
    ]);
  });
});

onUnaVez("postulacion.vista_transportista", ({ transportistaId }) => {
  after(() => notifyTransportista(transportistaId).catch(() => {}));
});

onUnaVez("postulacion.vista_empresa", ({ empresaId }) => {
  after(() => notifyEmpresa(empresaId).catch(() => {}));
});

onUnaVez("disponibilidad.activada", (e) => {
  const { transportistaId, vehiculo, zona, lat, lng, radioKm, disponibleHoy, fecha, salidaDesde, salidaDestino, viaje } = e;
  const cuando = fecha ? etiquetaFecha(fecha) : null;
  const title = viaje
    ? "Transportista viajando por tu zona"
    : cuando === "Hoy" || (!fecha && disponibleHoy)
      ? "Transportista disponible hoy"
      : "Nuevo transportista disponible";
  const body =
    viaje && salidaDesde && salidaDestino
      ? `${getVehiculoLabel(vehiculo)}: ${salidaDesde} → ${salidaDestino}${cuando ? ` · ${cuando}` : ""}`
      : `${getVehiculoLabel(vehiculo)} en ${zona}${cuando ? ` · ${cuando}` : ""}`;
  // Sin notifyEmpresa() a cada empresa: serían N recálculos por un solo
  // evento. El contador de la campana se pone al día solo en el próximo
  // tick de 10s de cada stream abierto (app/api/events/route.ts).
  after(() =>
    sendPushToEmpresasCercanas(
      { title, body, url: "/empresa/transportistas" },
      lat,
      lng,
      radioKm,
      transportistaId,
      viaje,
    ).catch(() => {}),
  );
});

onUnaVez("oferta-privada.creada",({ transportistaId, cargaId, titulo }) => {
  after(async () => {
    await Promise.allSettled([
      sendPushToUser(transportistaId, {
        title: "Nueva oferta directa",
        body: `Un cliente te ofrece un servicio: ${titulo}`,
        url: `/transportista/cargas/${cargaId}`,
      }),
      notifyTransportista(transportistaId),
    ]);
  });
});

onUnaVez("mensaje.creado", ({ postulacionId, destinatarioId, destinatarioRole, autorNombre, cuerpo }) => {
  const preview = cuerpo.length > 80 ? `${cuerpo.slice(0, 80)}…` : cuerpo;
  const url =
    destinatarioRole === "empresa"
      ? `/empresa/conversaciones/${postulacionId}`
      : `/transportista/conversaciones/${postulacionId}`;

  after(async () => {
    await Promise.allSettled([
      sendPushToUser(destinatarioId, { title: `Mensaje de ${autorNombre}`, body: preview, url }),
      destinatarioRole === "empresa"
        ? notifyEmpresa(destinatarioId)
        : notifyTransportista(destinatarioId),
    ]);
  });
});
