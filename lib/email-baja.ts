import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { absoluteUrl } from "@/lib/site";

/**
 * Link de baja de los emails de cargas nuevas: `<userId>.<firma>`, firmado con
 * SESSION_SECRET para que nadie dé de baja a otro cambiando el id. No vence:
 * un email viejo tiene que poder seguir dando de baja.
 */

function firmar(userId: string): string {
  return createHmac("sha256", process.env.SESSION_SECRET ?? "")
    .update(`baja-cargas:${userId}`)
    .digest("base64url")
    .slice(0, 22);
}

export function tokenBajaEmail(userId: string): string {
  return `${userId}.${firmar(userId)}`;
}

/** Id del usuario, o null si el token no es auténtico. */
export function leerTokenBajaEmail(token: unknown): string | null {
  if (typeof token !== "string") return null;
  const match = token.match(/^([a-z0-9]{10,40})\.([A-Za-z0-9_-]{22})$/);
  if (!match) return null;
  const esperada = Buffer.from(firmar(match[1]));
  const recibida = Buffer.from(match[2]);
  return esperada.length === recibida.length && timingSafeEqual(esperada, recibida) ? match[1] : null;
}

/** Página con el botón de baja (el link del cuerpo del email). */
export function urlPaginaBaja(userId: string): string | undefined {
  return absoluteUrl(`/baja-emails?t=${tokenBajaEmail(userId)}`);
}

/** Baja en un clic (RFC 8058), la que usa el botón "Anular suscripción" de Gmail. */
export function urlBajaUnClic(userId: string): string | undefined {
  return absoluteUrl(`/api/email/baja?t=${tokenBajaEmail(userId)}`);
}
