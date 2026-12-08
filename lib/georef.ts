/**
 * Búsqueda de localidades desde el navegador. Consulta /api/localidades, que
 * busca en la copia local del Georef (lib/localidades.ts) en vez de la API de
 * datos.gob.ar, que a veces se cae. El servidor (bot de WhatsApp) usa
 * lib/localidades.ts directo.
 */

export type Localidad = { label: string; lat: number; lng: number };

async function consultar(params: Record<string, string>): Promise<Localidad[]> {
  const res = await fetch(`/api/localidades?${new URLSearchParams(params)}`);
  if (!res.ok) return [];
  return ((await res.json()) as { localidades: Localidad[] }).localidades ?? [];
}

/** Sugerencias para el autocompletado (desde 2 letras). */
export async function sugerirLocalidades(consulta: string): Promise<Localidad[]> {
  if (consulta.trim().length < 2) return [];
  return consultar({ q: consulta });
}

/** Localidad con ese nombre exacto ("Rosario, Santa Fe"), o null. */
export async function buscarLocalidadExacta(lugar: string): Promise<Localidad | null> {
  if (!lugar.trim()) return null;
  const [l] = await consultar({ q: lugar, exacto: "1" });
  return l ?? null;
}

/** Caja que contiene a la Argentina continental, para descartar ubicaciones de otro país. */
export function dentroDeArgentina(lat: number, lng: number): boolean {
  return lat >= -55.1 && lat <= -21.7 && lng >= -73.6 && lng <= -53.5;
}
