import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

const LANDING = "app/(landing)/_components";

/**
 * Archivos de los que sale el contenido de cada página. Su último commit es el
 * `lastModified` del sitemap: así Google y Bing saben qué cambió sin que haya
 * que pedir la indexación a mano. Si una página pasa a depender de otro
 * archivo, sumarlo acá.
 */
const PAGINAS: { path: string; archivos: string[]; changeFrequency: "weekly" | "monthly"; priority: number }[] = [
  { path: "", archivos: ["app/page.tsx"], changeFrequency: "monthly", priority: 0.6 },
  { path: "/enviar", archivos: ["app/(landing)/enviar", LANDING], changeFrequency: "weekly", priority: 1 },
  { path: "/para-transportistas", archivos: ["app/(landing)/para-transportistas", LANDING], changeFrequency: "weekly", priority: 1 },
  { path: "/publicar", archivos: ["app/publicar"], changeFrequency: "monthly", priority: 0.8 },
];

/**
 * Commits que marcan el borde de un clon superficial (el build clona con poca
 * historia). Ese commit figura como si agregara todos los archivos, así que su
 * fecha no dice cuándo cambió una página.
 */
function bordesClonSuperficial(): Set<string> {
  const archivo = join(process.cwd(), ".git", "shallow");
  if (!existsSync(archivo)) return new Set();
  return new Set(readFileSync(archivo, "utf8").split(/\s+/).filter(Boolean));
}

/** Fecha del último commit que tocó esos archivos, o undefined si no se puede saber. */
function ultimoCambio(archivos: string[], bordes: Set<string>): Date | undefined {
  try {
    const salida = execFileSync("git", ["log", "-1", "--format=%H %cI", "--", ...archivos], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (!salida) return undefined;
    const [sha, fecha] = salida.split(" ");
    if (bordes.has(sha)) return undefined;
    const d = new Date(fecha);
    return Number.isNaN(d.getTime()) ? undefined : d;
  } catch {
    // Sin git en el build: el sitemap sale igual, sin fechas.
    return undefined;
  }
}

export default function sitemap(): MetadataRoute.Sitemap {
  if (!SITE_URL) return [];
  const bordes = bordesClonSuperficial();

  return PAGINAS.map(({ path, archivos, changeFrequency, priority }) => ({
    url: `${SITE_URL}${path}`,
    lastModified: ultimoCambio(archivos, bordes),
    changeFrequency,
    priority,
  }));
}
