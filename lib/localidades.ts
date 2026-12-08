import "server-only";
import datos from "@/lib/data/localidades-ar.json";
import type { Localidad } from "@/lib/georef";

/**
 * Localidades argentinas en memoria, sin depender de la API Georef: cuando
 * apis.datos.gob.ar se cae (pasó en diciembre de 2026, devolvía 521) el
 * autocompletado se quedaba sin lista y no se podía elegir ninguna ciudad.
 *
 * `lib/data/localidades-ar.json` sale del archivo oficial del Georef
 * (https://infra.datos.gob.ar/georef/localidades.json, 4028 localidades del
 * INDEC), recortado a [nombre, provincia, lat, lng]. Las localidades casi no
 * cambian: alcanza con regenerarlo de vez en cuando.
 */

type Fila = [nombre: string, provincia: string, lat: number, lng: number];

/** Sin tildes, en minúscula y sin espacios dobles, para comparar lo que se escribe. */
function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const CABA: Localidad = { label: "Ciudad Autónoma de Buenos Aires", lat: -34.6037, lng: -58.3816 };
/** El Georef tiene a CABA como provincia (con sus barrios), no como localidad: se busca por estos nombres. */
const NOMBRES_CABA = ["caba", "capital federal", "ciudad autonoma de buenos aires", "ciudad de buenos aires", "buenos aires"];

// Las ciudades grandes vienen partidas en varias filas con el mismo nombre
// (Córdoba, Mar del Plata): queda la primera, para no repetirlas en la lista.
const vistas = new Set<string>();
const LOCALIDADES = (datos as Fila[]).flatMap(([nombre, provincia, lat, lng]) => {
  const label = `${nombre}, ${provincia}`;
  if (vistas.has(label)) return [];
  vistas.add(label);
  return [{ label, lat, lng, nombre: normalizar(nombre), provincia: normalizar(provincia) }];
});

/**
 * Hasta `max` localidades para el autocompletado. Primero las que se llaman
 * exactamente así, después las que empiezan con lo escrito, después las que
 * tienen una palabra que empieza así. "Rosario, santa" filtra por provincia.
 */
export function buscarLocalidades(consulta: string, max = 8): Localidad[] {
  const [nombreRaw, provinciaRaw = ""] = consulta.split(",");
  const nombre = normalizar(nombreRaw);
  const provincia = normalizar(provinciaRaw);
  if (nombre.length < 2) return [];

  const exactas: Localidad[] = [];
  const empiezan: Localidad[] = [];
  const palabra: Localidad[] = [];
  for (const l of LOCALIDADES) {
    if (provincia && !l.provincia.startsWith(provincia)) continue;
    if (l.nombre === nombre) exactas.push(l);
    else if (l.nombre.startsWith(nombre)) empiezan.push(l);
    else if (l.nombre.includes(` ${nombre}`)) palabra.push(l);
  }
  const caba = !provincia && NOMBRES_CABA.some((n) => n.startsWith(nombre) || nombre.startsWith(n)) ? [CABA] : [];
  return [...caba, ...exactas, ...empiezan, ...palabra]
    .slice(0, max)
    .map(({ label, lat, lng }) => ({ label, lat, lng }));
}

/** Localidad con ese nombre exacto ("Rosario, Santa Fe" o solo "Rosario"). */
export function localidadExacta(lugar: string): Localidad | null {
  const [nombreRaw, provinciaRaw = ""] = lugar.split(",");
  const nombre = normalizar(nombreRaw);
  const provincia = normalizar(provinciaRaw);
  if (!nombre) return null;
  if (NOMBRES_CABA.includes(nombre) && (!provincia || NOMBRES_CABA.includes(provincia))) return CABA;
  const candidatas = LOCALIDADES.filter((l) => l.nombre === nombre);
  const elegida = candidatas.find((l) => provincia && l.provincia === provincia) ?? candidatas[0];
  return elegida ? { label: elegida.label, lat: elegida.lat, lng: elegida.lng } : null;
}

/** Centro de la ciudad que escribió la persona (bot de WhatsApp), o null si no la conocemos. */
export function centroDeLocalidad(lugar: string | null): Localidad | null {
  if (!lugar) return null;
  // "Buenos Aires" a secas casi siempre quiere decir la capital, no la provincia.
  if (/^(caba|capital federal|ciudad de buenos aires|ciudad aut[oó]noma|buenos aires)\b/i.test(lugar.trim())) {
    return { label: lugar, lat: CABA.lat, lng: CABA.lng };
  }
  return localidadExacta(lugar);
}
