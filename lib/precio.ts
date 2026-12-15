/**
 * Unidad del precio que ofrece el transportista. Solo es "por tonelada" cuando
 * la carga es a granel y se pesa en toneladas; una carga por bultos, kilos o
 * paquetería (cajas, sobres) se cotiza por el viaje completo. Antes se le
 * agregaba "/tn" a cualquier oferta, y una caja quedaba en "$32.000/tn".
 */
export type CargaParaPrecio = {
  tipoCarga?: string | null;
  peso?: number | null;
  pesoUnidad?: string | null;
};

export function precioPorTonelada(c: CargaParaPrecio): boolean {
  if (c.tipoCarga === "paqueteria") return false;
  return c.peso != null && (c.pesoUnidad ?? "tonelada") === "tonelada";
}

/** "/tn" o "", para pegar después del monto. */
export function sufijoPrecio(c: CargaParaPrecio): string {
  return precioPorTonelada(c) ? "/tn" : "";
}

/** "$35.000/tn" o "$35.000". */
export function formatPrecioOferta(precio: number, c: CargaParaPrecio): string {
  return `$${precio.toLocaleString("es-AR")}${sufijoPrecio(c)}`;
}
