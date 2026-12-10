/**
 * Cuánto se desvía un transportista de su viaje anunciado para llevar una
 * carga: compara origen → destino del viaje con origen → retiro → entrega →
 * destino. Con km de manejo de Mapbox Directions; si Mapbox no responde, una
 * estimación en línea recta con un factor de ruta.
 *
 * Solo servidor (usa fetch con la caché de Next).
 */

type Punto = { lat: number; lng: number };

export type Desvio = {
  /** Km del viaje anunciado, sin la carga. */
  viajeKm: number;
  /** Km del viaje pasando a retirar y entregar la carga. */
  conCargaKm: number;
  /** Km de más (nunca negativo). */
  extraKm: number;
  /** "ruta": km de manejo reales; "estimado": línea recta × factor. */
  fuente: "ruta" | "estimado";
};

/** La ruta real es más larga que la recta: ~25 % en rutas argentinas. */
const FACTOR_RUTA = 1.25;

function haversineKm(a: Punto, b: Punto): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function recorridoEstimadoKm(puntos: Punto[]): number {
  let km = 0;
  for (let i = 1; i < puntos.length; i++) km += haversineKm(puntos[i - 1], puntos[i]);
  return km * FACTOR_RUTA;
}

/** Km de manejo pasando por los puntos en orden, o null si Mapbox no responde. */
async function recorridoRutaKm(puntos: Punto[]): Promise<number | null> {
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  if (!token) return null;
  // Redondeo a ~100 m: mismas consultas comparten caché.
  const coords = puntos.map((p) => `${p.lng.toFixed(3)},${p.lat.toFixed(3)}`).join(";");
  try {
    const res = await fetch(
      `https://api.mapbox.com/directions/v5/mapbox/driving/${coords}?overview=false&access_token=${token}`,
      { cache: "force-cache", signal: AbortSignal.timeout(4000) },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { routes?: { distance: number }[] };
    const metros = data.routes?.[0]?.distance;
    return typeof metros === "number" ? metros / 1000 : null;
  } catch {
    return null;
  }
}

export async function calcularDesvio(
  viaje: { origen: Punto; destino: Punto },
  carga: { origen: Punto; destino: Punto },
): Promise<Desvio> {
  const directo = [viaje.origen, viaje.destino];
  const conCarga = [viaje.origen, carga.origen, carga.destino, viaje.destino];

  const [rutaDirecto, rutaConCarga] = await Promise.all([recorridoRutaKm(directo), recorridoRutaKm(conCarga)]);
  const ruta = rutaDirecto != null && rutaConCarga != null;
  const viajeKm = ruta ? rutaDirecto : recorridoEstimadoKm(directo);
  const conCargaKm = ruta ? rutaConCarga : recorridoEstimadoKm(conCarga);

  return {
    viajeKm: Math.round(viajeKm),
    conCargaKm: Math.round(conCargaKm),
    extraKm: Math.max(0, Math.round(conCargaKm - viajeKm)),
    fuente: ruta ? "ruta" : "estimado",
  };
}
