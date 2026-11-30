import "server-only";
import { after } from "next/server";
import { db } from "./db";

/** Cada cuánto, como mucho, se vuelve a escribir `lastActiveAt` de un usuario. */
const INTERVALO_ACTIVIDAD_MS = 6 * 60 * 60 * 1000;

/**
 * Última escritura por usuario en esta instancia. Evita ir a la base en cada
 * request; entre instancias distintas el filtro del `updateMany` hace de tope.
 */
const ultimaEscritura = new Map<string, number>();

/** Marca un inicio de sesión (login, registro o entrada por el chat de publicar). */
export async function registrarLogin(userId: string) {
  const ahora = new Date();
  ultimaEscritura.set(userId, ahora.getTime());
  await db.user.update({
    where: { id: userId },
    data: { lastLoginAt: ahora, lastActiveAt: ahora },
  });
}

/**
 * Marca que el usuario usó la app con la sesión ya abierta. Escribe después de
 * mandar la respuesta y a lo sumo una vez cada `INTERVALO_ACTIVIDAD_MS`.
 */
export function registrarActividad(userId: string) {
  const ahora = Date.now();
  const previa = ultimaEscritura.get(userId);
  if (previa && ahora - previa < INTERVALO_ACTIVIDAD_MS) return;
  ultimaEscritura.set(userId, ahora);

  after(async () => {
    try {
      await db.user.updateMany({
        where: {
          id: userId,
          OR: [
            { lastActiveAt: null },
            { lastActiveAt: { lt: new Date(ahora - INTERVALO_ACTIVIDAD_MS) } },
          ],
        },
        data: { lastActiveAt: new Date(ahora) },
      });
    } catch (err) {
      console.error("[actividad] no se pudo registrar", err);
    }
  });
}
