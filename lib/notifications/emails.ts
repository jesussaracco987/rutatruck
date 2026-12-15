import { db } from "@/lib/db";
import { sendEmail, sendEmailBatch } from "@/lib/resend";
import { absoluteUrl } from "@/lib/site";
import { urlBajaUnClic, urlPaginaBaja } from "@/lib/email-baja";
import { TIPO_CARGA_LABELS } from "@/lib/tipos-carga";
import { DIAS_EN_CONFIRMACION_ABANDONADA } from "@/lib/plazos";

/**
 * Emails a quien publica una carga. Son el único aviso que le llega a alguien
 * que publicó desde `/publicar` y cerró la pestaña sin aceptar notificaciones:
 * sin esto no se entera de las postulaciones ni recuerda que tiene cuenta.
 */

function escapeHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function plantilla({
  titulo,
  parrafos,
  boton,
  pie,
}: {
  titulo: string;
  parrafos: string[];
  boton?: { texto: string; url: string };
  pie: string;
}): string {
  return `
    <!DOCTYPE html>
    <html>
    <body style="margin:0;padding:0;background:#0C1E1E;font-family:sans-serif;">
      <table width="100%" cellpadding="0" cellspacing="0" style="background:#0C1E1E;padding:40px 20px;">
        <tr><td align="center">
          <table width="100%" style="max-width:480px;background:#112424;border-radius:16px;border:1px solid #1E3838;padding:40px;">
            <tr><td>
              <p style="margin:0 0 8px;font-size:22px;font-weight:700;color:#fff;">
                <span style="color:#2DD4BF;">CLICK</span>CARGO
              </p>
              <p style="margin:0 0 28px;font-size:11px;letter-spacing:2px;color:#2DD4BF;opacity:.7;text-transform:uppercase;">
                Red integral de cargas
              </p>
              <h2 style="margin:0 0 12px;font-size:18px;color:#fff;font-weight:600;">${titulo}</h2>
              ${parrafos
                .map((p) => `<p style="margin:0 0 16px;font-size:14px;color:#9CA3AF;line-height:1.6;">${p}</p>`)
                .join("")}
              ${
                boton
                  ? `<p style="margin:12px 0 28px;">
                      <a href="${boton.url}" style="display:inline-block;background:#2DD4BF;color:#0C1E1E;font-weight:700;font-size:14px;text-decoration:none;padding:12px 24px;border-radius:10px;">${boton.texto}</a>
                    </p>`
                  : ""
              }
              <p style="margin:0;font-size:12px;color:#4B5563;line-height:1.5;">${pie}</p>
            </td></tr>
          </table>
        </td></tr>
      </table>
    </body>
    </html>
  `;
}

async function enviar(etiqueta: string, opciones: { to: string; subject: string; html: string }) {
  const result = await sendEmail(opciones);
  if (result.error) console.error(`[emails] ${etiqueta}: Resend error:`, result.error);
}

/** Confirmación de publicación, con el recordatorio de cómo volver a entrar. */
export async function emailCargaPublicada(cargaId: number) {
  const carga = await db.carga.findUnique({
    where: { id: cargaId },
    select: { titulo: true, empresa: { select: { email: true } } },
  });
  // Cuenta sin email (entra con el teléfono): el aviso le llega por la app.
  if (!carga?.empresa.email) return;
  const destinatario = carga.empresa.email;

  const titulo = escapeHtml(carga.titulo);
  const email = escapeHtml(destinatario);
  const link = absoluteUrl(`/empresa/cargas/${cargaId}`);
  const recuperar = absoluteUrl("/recuperar-contrasena");

  await enviar("carga publicada", {
    to: destinatario,
    subject: `Tu carga está publicada: ${carga.titulo}`,
    html: plantilla({
      titulo: "Tu carga está publicada",
      parrafos: [
        `<strong style="color:#fff;">${titulo}</strong> ya está visible y les avisamos a los transportistas de la zona.`,
        "Cuando alguien se postule te mandamos un email. Ahí vas a poder ver su reputación, elegir y coordinar por chat.",
        `Para entrar usá este email (<strong style="color:#fff;">${email}</strong>) y la contraseña que elegiste.`,
      ],
      boton: link ? { texto: "Ver mi carga", url: link } : undefined,
      pie: recuperar
        ? `¿No te acordás la contraseña? <a href="${recuperar}" style="color:#2DD4BF;">Recuperala acá</a>.`
        : "Si no publicaste esta carga, ignorá este email.",
    }),
  });
}

/**
 * Aviso de la primera postulación de una carga. Las siguientes no generan
 * email (llegan por push y en la app), para no llenarle la casilla.
 */
export async function emailPrimeraPostulacion(cargaId: number) {
  const [carga, postulaciones] = await Promise.all([
    db.carga.findUnique({
      where: { id: cargaId },
      select: { titulo: true, empresa: { select: { email: true } } },
    }),
    db.postulacion.count({ where: { cargaId } }),
  ]);
  if (!carga?.empresa.email || postulaciones !== 1) return;
  const destinatario = carga.empresa.email;

  const titulo = escapeHtml(carga.titulo);
  const link = absoluteUrl(`/empresa/cargas/${cargaId}`);

  await enviar("primera postulación", {
    to: destinatario,
    subject: `Un transportista se postuló a tu carga: ${carga.titulo}`,
    html: plantilla({
      titulo: "Tenés una postulación",
      parrafos: [
        `Un transportista se postuló a <strong style="color:#fff;">${titulo}</strong>.`,
        "Entrá para ver quién es, su reputación y su oferta. Si te sirve, lo elegís y coordinan por chat.",
      ],
      boton: link ? { texto: "Ver postulaciones", url: link } : undefined,
      pie: "Te avisamos por email solo la primera postulación de cada carga. Las siguientes las ves en ClickCargo.",
    }),
  });
}

const ROLES_TRANSPORTISTA = ["TRANSPORTISTA", "TRANSPORTISTA_FLOTA", "EMPRESA_TRANSPORTISTA"] as const;

/**
 * Tope de un email de carga nueva por transportista cada 24 h. El push avisa
 * de todas; el email es para traer de vuelta al que no entra hace tiempo, y
 * con varias cargas por día terminaría en spam (y pasaría el límite diario
 * del plan de Resend).
 */
const TOPE_EMAIL_NUEVA_CARGA_MS = 24 * 60 * 60 * 1000;

/** Límite de emails por llamada de la API batch de Resend. */
const LOTE_RESEND = 100;

/**
 * Aviso por email de una carga nueva a todos los transportistas con email
 * (los tres roles), sin filtro de zona. Complementa el push: muchos no
 * activaron las notificaciones o las perdieron al cambiar de celular.
 */
export async function emailNuevaCargaATransportistas(cargaId: number) {
  const carga = await db.carga.findUnique({
    where: { id: cargaId },
    select: {
      origen: true,
      destino: true,
      tipoCarga: true,
      fechaCarga: true,
      cantidadCamiones: true,
      esPrivada: true,
      empresaId: true,
    },
  });
  if (!carga || carga.esPrivada) return;

  const limite = new Date(Date.now() - TOPE_EMAIL_NUEVA_CARGA_MS);
  const destinatarios = await db.user.findMany({
    where: {
      role: { in: [...ROLES_TRANSPORTISTA] },
      id: { not: carga.empresaId },
      email: { not: null },
      emailNuevasCargas: true,
      OR: [{ ultimoEmailNuevaCargaEn: null }, { ultimoEmailNuevaCargaEn: { lt: limite } }],
    },
    select: { id: true, email: true },
  });
  if (destinatarios.length === 0) return;

  const ruta = `${carga.origen} → ${carga.destino}`;
  const tipo = TIPO_CARGA_LABELS[carga.tipoCarga] ?? carga.tipoCarga;
  const fecha = carga.fechaCarga.toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "America/Argentina/Buenos_Aires",
  });
  const camiones = carga.cantidadCamiones > 1 ? ` · ${carga.cantidadCamiones} vehículos` : "";
  const link = absoluteUrl(`/transportista/cargas/${cargaId}`);

  const emails = destinatarios.map((u) => {
    const baja = urlPaginaBaja(u.id);
    const bajaUnClic = urlBajaUnClic(u.id);
    return {
      to: u.email!,
      subject: `Nueva carga: ${ruta}`,
      headers: bajaUnClic
        ? { "List-Unsubscribe": `<${bajaUnClic}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
        : undefined,
      html: plantilla({
        titulo: "Hay una carga nueva en ClickCargo",
        parrafos: [
          `<strong style="color:#fff;">${escapeHtml(ruta)}</strong>`,
          `${escapeHtml(tipo)} · ${escapeHtml(fecha)}${camiones}`,
          "Entrá para ver el detalle y postularte. El cliente elige entre los que se postulan.",
        ],
        boton: link ? { texto: "Ver la carga", url: link } : undefined,
        pie: baja
          ? `Te llega porque tenés cuenta de transportista en ClickCargo. <a href="${baja}" style="color:#2DD4BF;">No quiero recibir más estos emails</a>.`
          : "Te llega porque tenés cuenta de transportista en ClickCargo.",
      }),
    };
  });

  for (let i = 0; i < emails.length; i += LOTE_RESEND) {
    const lote = emails.slice(i, i + LOTE_RESEND);
    const result = await sendEmailBatch(lote);
    if (result.error) {
      console.error("[emails] carga nueva: Resend error:", result.error);
      continue;
    }
    await db.user.updateMany({
      where: { id: { in: destinatarios.slice(i, i + LOTE_RESEND).map((u) => u.id) } },
      data: { ultimoEmailNuevaCargaEn: new Date() },
    });
  }
}

/**
 * El transportista marcó la carga como entregada: quien publicó tiene que
 * confirmar o abrir una disputa. Pide una acción con plazo, así que no puede
 * depender solo del push.
 */
export async function emailViajeCompletado(cargaId: number, transportistaNombre: string) {
  const carga = await db.carga.findUnique({
    where: { id: cargaId },
    select: { titulo: true, empresa: { select: { email: true } } },
  });
  if (!carga?.empresa.email) return;

  const link = absoluteUrl(`/empresa/cargas/${cargaId}`);
  await enviar("viaje completado", {
    to: carga.empresa.email,
    subject: `Confirmá la entrega: ${carga.titulo}`,
    html: plantilla({
      titulo: "Tu carga fue entregada",
      parrafos: [
        `<strong style="color:#fff;">${escapeHtml(transportistaNombre)}</strong> marcó <strong style="color:#fff;">${escapeHtml(carga.titulo)}</strong> como entregada.`,
        "Si llegó bien, confirmá la entrega y calificá al transportista. Si hubo un problema, abrí una disputa desde la carga.",
        `Si no respondés en ${DIAS_EN_CONFIRMACION_ABANDONADA} días, el viaje se da por cerrado.`,
      ],
      boton: link ? { texto: "Confirmar entrega", url: link } : undefined,
      pie: "Te avisamos porque publicaste esta carga en ClickCargo.",
    }),
  });
}
