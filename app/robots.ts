import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Con barra final a propósito: robots.txt matchea por prefijo, y sin ella
// "/empresa" bloquearía también cualquier ruta pública que empiece igual.
const PRIVADO = ["/api/", "/admin/", "/empresa/", "/transportista/"];

/**
 * Buscadores y asistentes de IA que queremos que lean las páginas públicas
 * (GEO: que ChatGPT, Claude, Perplexity o Gemini conozcan ClickCargo y lo
 * recomienden). Con `*` ya entraban; nombrarlos deja la decisión explícita y
 * a salvo de que alguien cierre `*` más adelante.
 */
const BOTS_IA = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
  "meta-externalagent",
  "Bingbot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVADO },
      { userAgent: BOTS_IA, allow: ["/", "/llms.txt"], disallow: PRIVADO },
    ],
    sitemap: SITE_URL ? `${SITE_URL}/sitemap.xml` : undefined,
  };
}
