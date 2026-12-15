/**
 * Fecha de carga o de entrega para mostrar ("13/11/2026").
 *
 * Son fechas sin hora: "2026-11-13" se guarda como medianoche UTC. Mostrarla en
 * hora argentina (UTC-3) la corre al día anterior a las 21 h, así que se formatea
 * en UTC. Sirve en el servidor y en el navegador, con un Date o el string ISO.
 */
export function formatFechaDia(fecha: Date | string): string {
  return new Date(fecha).toLocaleDateString("es-AR", { timeZone: "UTC" });
}

/**
 * El día de hoy en Argentina, guardado como esas fechas (medianoche UTC). Para
 * comparar contra fechaCarga/fechaCupo: `fecha < inicioDeHoyArgentina()` es "ese
 * día ya terminó en Argentina".
 *
 * Comparar contra `new Date()` las da por pasadas a las 21 h del día anterior, y
 * usar el día UTC de hoy se adelanta un día entre las 21 h y la medianoche.
 */
export function inicioDeHoyArgentina(ahora: Date = new Date()): Date {
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(ahora);
  return new Date(`${dia}T00:00:00.000Z`);
}

const TZ_ARGENTINA = "America/Argentina/Buenos_Aires";

/**
 * Cuándo pasó algo, contado en días de Argentina: "hoy", "ayer", "hace 5 días",
 * y la fecha ("13/10/2026") pasado un mes. Para fechas con hora (lastLoginAt,
 * lastActiveAt), no para las fechas sin hora de carga o entrega.
 */
export function formatHaceDias(fecha: Date | string, ahora: Date = new Date()): string {
  const f = new Date(fecha);
  const dias = Math.round(
    (inicioDeHoyArgentina(ahora).getTime() - inicioDeHoyArgentina(f).getTime()) / 86_400_000
  );
  if (dias <= 0) return "hoy";
  if (dias === 1) return "ayer";
  if (dias <= 30) return `hace ${dias} días`;
  return f.toLocaleDateString("es-AR", { timeZone: TZ_ARGENTINA });
}

/** Fecha y hora en Argentina ("13/11/2026, 14:32"), para tooltips. */
export function formatFechaHoraArgentina(fecha: Date | string): string {
  return new Date(fecha).toLocaleString("es-AR", {
    timeZone: TZ_ARGENTINA,
    dateStyle: "short",
    timeStyle: "short",
  });
}

/** "HH:MM" válido (00:00–23:59), o null. */
export function horaHHMM(v: unknown): string | null {
  return typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null;
}

/** "08:30" → "8:30 h". Para horas sueltas sin fecha (hora de carga, hora propuesta). */
export function formatHora(hora: string | null | undefined): string | null {
  const h = horaHHMM(hora);
  return h ? `${h.replace(/^0(\d)/, "$1")} h` : null;
}
