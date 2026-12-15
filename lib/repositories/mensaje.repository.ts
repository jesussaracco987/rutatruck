import { db } from "@/lib/db";
import { esChatVigente, whereChatVigente, labelChatPorVencer, CHAT_RETENCION_FINALIZADA_MS } from "@/lib/chat";
import { puedeChatear, wherePuedeChatear, whereMatchConfirmado, whereMiembroConChat } from "@/lib/match";

// El chat se abre con el match confirmado o, mientras no se cobra comisión,
// desde la postulación (consulta previa). La regla vive en lib/match.ts.

/** La carga de quien publica con sus transportistas aceptados, para el mensaje a todos. */
export async function findCargaConAceptadosParaDifusion(cargaId: number, empresaId: string) {
  return db.carga.findUnique({
    where: { id: cargaId, empresaId },
    select: {
      titulo: true,
      estado: true,
      finalizadaEn: true,
      empresa: { select: { name: true } },
      postulaciones: {
        where: { estado: "ACEPTADA" },
        select: { id: true, transportistaId: true, estado: true, matchConfirmadoEn: true, grupoLiderId: true },
      },
    },
  });
}

export async function crearMensaje(postulacionId: number, autorId: string, cuerpo: string) {
  return db.mensaje.create({ data: { postulacionId, autorId, cuerpo } });
}

/**
 * Los mensajes del hilo. Sin cursor devuelve la ÚLTIMA página, no la primera:
 * ordenar ascendente con `take` traía los 200 mensajes más viejos y escondía
 * los recientes en cuanto una conversación pasaba ese largo.
 */
export async function findMensajesDeHilo(postulacionId: number, sinceId?: number, limit = 200) {
  if (sinceId) {
    return db.mensaje.findMany({
      where: { postulacionId, id: { gt: sinceId } },
      orderBy: { id: "asc" },
      take: limit,
    });
  }

  const ultimos = await db.mensaje.findMany({
    where: { postulacionId },
    orderBy: { id: "desc" },
    take: limit,
  });
  return ultimos.reverse();
}

export async function marcarLeidos(postulacionId: number, userId: string) {
  const { count } = await db.mensaje.updateMany({
    where: { postulacionId, autorId: { not: userId }, leidoEn: null },
    data: { leidoEn: new Date() },
  });
  return count;
}

export async function countMensajesNoLeidos(userId: string, role: "empresa" | "transportista") {
  return db.mensaje.count({
    where: {
      autorId: { not: userId },
      leidoEn: null,
      postulacion: {
        AND: [
          wherePuedeChatear(),
          role === "empresa" ? { carga: { empresaId: userId } } : whereHiloDeTransportista(userId),
        ],
      },
    },
  });
}

/** Hilos donde escribe un transportista: los suyos y el chat grupal del líder de su grupo. */
function whereHiloDeTransportista(userId: string) {
  return {
    OR: [{ transportistaId: userId }, { miembros: { some: whereMiembroConChat(userId) } }],
  };
}

/**
 * El hilo, con los datos de la contraparte, solo si `userId` es una de las dos
 * partes: el transportista de la postulación o la empresa dueña de la carga.
 *
 * Exige que el hilo esté habilitado para ambos lados (ver puedeChatear): con
 * match confirmado, o como consulta previa sobre una carga ACTIVA. Antes la
 * empresa entraba con solo
 * ser dueña de la carga, así que al cancelarse —lo que manda todas las
 * postulaciones a RECHAZADA— el transportista quedaba afuera pero la empresa
 * seguía pudiendo escribir mensajes que ya no le llegaban a nadie.
 */
export async function findPostulacionParaChat(postulacionId: number, userId: string) {
  const postulacion = await db.postulacion.findUnique({
    where: { id: postulacionId },
    select: {
      id: true,
      estado: true,
      matchConfirmadoEn: true,
      grupoLiderId: true,
      transportistaId: true,
      transportista: { select: { name: true } },
      // Postulación grupal: este hilo es el chat del grupo y los miembros
      // aceptados (con su match) también son parte.
      miembros: {
        where: { estado: "ACEPTADA", ...whereMatchConfirmado() },
        select: { transportistaId: true, transportista: { select: { name: true } } },
      },
      carga: {
        select: {
          id: true,
          titulo: true,
          origen: true,
          destino: true,
          estado: true,
          finalizadaEn: true,
          empresaId: true,
          empresa: { select: { name: true } },
        },
      },
    },
  });
  if (!postulacion) return null;
  const esParte =
    postulacion.transportistaId === userId ||
    postulacion.carga.empresaId === userId ||
    postulacion.miembros.some((m) => m.transportistaId === userId);
  if (!esParte) return null;
  if (!puedeChatear(postulacion)) return null;
  if (!esChatVigente(postulacion.carga)) return null;
  return postulacion;
}

/** La postulación aceptada de un transportista en una carga, para linkear al hilo desde la carga. */
export async function findPostulacionAceptadaDeTransportista(cargaId: number, transportistaId: string) {
  return db.postulacion.findFirst({
    where: { cargaId, transportistaId, estado: "ACEPTADA" },
    select: { id: true },
  });
}

/** Borra los mensajes de cargas FINALIZADA hace más de 24h. Se llama desde un cron ya existente. */
export async function eliminarMensajesFinalizadosVencidos() {
  const cutoff = new Date(Date.now() - CHAT_RETENCION_FINALIZADA_MS);
  const { count } = await db.mensaje.deleteMany({
    where: { postulacion: { carga: { estado: "FINALIZADA", finalizadaEn: { lt: cutoff } } } },
  });
  return count;
}

export type ConversacionResumen = {
  postulacionId: number;
  cargaId: number;
  titulo: string;
  origen: string;
  destino: string;
  estado: string;
  contraparteNombre: string;
  ultimoMensaje: string | null;
  ultimoMensajeEn: Date;
  noLeidos: number;
  avisoVencimiento: string | null;
  /** Hilo abierto desde la postulación, antes de que lo elijan (ver lib/match.ts). */
  consultaPrevia: boolean;
};

/**
 * Una fila por hilo, o sea por postulación aceptada. Para una empresa con una
 * convocatoria de tres camiones eso son tres conversaciones distintas sobre la
 * misma carga, una por transportista.
 */
export async function findConversaciones(
  userId: string,
  role: "empresa" | "transportista",
): Promise<ConversacionResumen[]> {
  const postulaciones = await db.postulacion.findMany({
    where: {
      AND: [
        wherePuedeChatear(),
        role === "empresa"
          ? { carga: { empresaId: userId, ...whereChatVigente() } }
          : { ...whereHiloDeTransportista(userId), carga: whereChatVigente() },
      ],
    },
    select: {
      id: true,
      estado: true,
      transportista: { select: { name: true } },
      _count: { select: { miembros: { where: { estado: "ACEPTADA", ...whereMatchConfirmado() } } } },
      carga: {
        select: {
          id: true,
          titulo: true,
          origen: true,
          destino: true,
          estado: true,
          updatedAt: true,
          finalizadaEn: true,
          empresa: { select: { name: true } },
        },
      },
    },
  });

  if (postulaciones.length === 0) return [];

  const ids = postulaciones.map((p) => p.id);

  // Agregados en la base en vez de traerse todos los mensajes a memoria como
  // antes. Se evita `distinct` a propósito: según el conector Prisma lo puede
  // resolver en memoria, que es exactamente lo que se quiere evitar acá.
  const [ultimoDeCadaHilo, noLeidos] = await Promise.all([
    db.mensaje.groupBy({
      by: ["postulacionId"],
      where: { postulacionId: { in: ids } },
      _max: { id: true },
    }),
    db.mensaje.groupBy({
      by: ["postulacionId"],
      where: { postulacionId: { in: ids }, autorId: { not: userId }, leidoEn: null },
      _count: { _all: true },
    }),
  ]);

  const ultimosIds = ultimoDeCadaHilo
    .map((g) => g._max.id)
    .filter((id): id is number => id !== null);

  const ultimos = ultimosIds.length
    ? await db.mensaje.findMany({
        where: { id: { in: ultimosIds } },
        select: { postulacionId: true, cuerpo: true, creadoEn: true },
      })
    : [];


  const ultimoPorHilo = new Map(ultimos.map((m) => [m.postulacionId, m]));
  const noLeidosPorHilo = new Map(noLeidos.map((g) => [g.postulacionId, g._count._all]));

  return postulaciones
    .map((p) => {
      const ultimo = ultimoPorHilo.get(p.id);
      return {
        postulacionId: p.id,
        cargaId: p.carga.id,
        titulo: p.carga.titulo,
        origen: p.carga.origen,
        destino: p.carga.destino,
        estado: p.carga.estado,
        contraparteNombre:
          role === "empresa"
            ? p._count.miembros > 0
              ? `Grupo de ${p.transportista.name} (${p._count.miembros + 1})`
              : p.transportista.name
            : p.carga.empresa.name,
        ultimoMensaje: ultimo?.cuerpo ?? null,
        ultimoMensajeEn: ultimo?.creadoEn ?? p.carga.updatedAt,
        noLeidos: noLeidosPorHilo.get(p.id) ?? 0,
        avisoVencimiento: labelChatPorVencer(p.carga),
        consultaPrevia: p.estado === "PENDIENTE",
      };
    })
    // Cada postulación pendiente es un hilo posible: sin este filtro la lista
    // de la empresa se llenaba de "Sin mensajes todavía" por cada postulante.
    // Las consultas aparecen recién cuando alguien escribió.
    .filter((c) => !c.consultaPrevia || c.ultimoMensaje !== null)
    .sort((a, b) => b.ultimoMensajeEn.getTime() - a.ultimoMensajeEn.getTime());
}

/** Mensajes que este autor escribió desde `desde`, para el límite de envío. */
export async function contarMensajesRecientesDeAutor(autorId: string, desde: Date) {
  return db.mensaje.count({ where: { autorId, creadoEn: { gte: desde } } });
}

/**
 * Chequeo mínimo de pertenencia al hilo. Lo usa el ping de "está escribiendo",
 * que se dispara cada 2s mientras alguien teclea: resolverlo con
 * findPostulacionParaChat traía la carga entera y los nombres de las dos partes
 * para una señal efímera que ni siquiera se persiste.
 */
export async function esParteDelHilo(postulacionId: number, userId: string) {
  const encontrada = await db.postulacion.findFirst({
    where: {
      id: postulacionId,
      AND: [wherePuedeChatear(), { carga: whereChatVigente() }],
      OR: [
        { transportistaId: userId },
        { carga: { empresaId: userId } },
        { miembros: { some: whereMiembroConChat(userId) } },
      ],
    },
    select: { id: true },
  });
  return encontrada !== null;
}

/**
 * Aviso automático en el hilo ("Juan dio por terminado el viaje"). El autor es
 * quien hizo la acción, así cuenta como no leído para el otro lado.
 */
export async function crearMensajeSistema(postulacionId: number, autorId: string, cuerpo: string) {
  return db.mensaje.create({ data: { postulacionId, autorId, cuerpo, sistema: true } });
}

/**
 * Los hilos de chat de los transportistas aceptados en una carga: cada
 * postulación aceptada habla en su propio hilo, o en el de su líder si va en
 * grupo. Devuelve también a todos los transportistas, miembros incluidos.
 */
export async function findHilosAceptadosDeCarga(cargaId: number) {
  const aceptadas = await db.postulacion.findMany({
    where: { cargaId, estado: "ACEPTADA" },
    select: { id: true, transportistaId: true, grupoLiderId: true, transportista: { select: { name: true } } },
  });
  return {
    hiloIds: [...new Set(aceptadas.map((p) => p.grupoLiderId ?? p.id))],
    transportistas: aceptadas.map((p) => ({ id: p.transportistaId, nombre: p.transportista.name })),
  };
}

/** El hilo donde habla este transportista en la carga: su postulación o la de su líder. */
export async function findHiloDeTransportista(cargaId: number, transportistaId: string) {
  const p = await db.postulacion.findUnique({
    where: { cargaId_transportistaId: { cargaId, transportistaId } },
    select: { id: true, grupoLiderId: true },
  });
  return p ? (p.grupoLiderId ?? p.id) : null;
}
