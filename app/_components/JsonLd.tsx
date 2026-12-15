import { PLAY_STORE_URL, PERFILES_SOCIALES, SITE_URL, absoluteUrl } from "@/lib/site";

/** Lo propio de cada landing: el servicio que ofrece y sus preguntas frecuentes. */
export type JsonLdPagina = {
  path: string;
  nombre: string;
  descripcion: string;
  /** Para quién es el servicio ("Quien necesita enviar una carga", "Transportistas"). */
  publico: string;
  tipoServicio: string;
  preguntas: { pregunta: string; respuesta: string }[];
};

/**
 * Datos estructurados para buscadores y asistentes de IA: quién es ClickCargo
 * (con sus redes, para que las asocie a la marca), que la app es gratuita en
 * Play Store y, en cada landing, el servicio y sus preguntas frecuentes. Las
 * FAQ en JSON-LD son de lo que más citan ChatGPT, Perplexity y los resúmenes
 * de Google cuando alguien pregunta "cómo consigo un flete" o "cargas para mi
 * camión".
 * Va en las páginas públicas (home y landings), no en las de la app.
 */
export default function JsonLd({ pagina }: { pagina?: JsonLdPagina }) {
  if (!SITE_URL) return null;

  const organizacion = `${SITE_URL}/#organizacion`;
  const graph: Record<string, unknown>[] = [
    {
      "@type": "Organization",
      "@id": organizacion,
      name: "ClickCargo",
      alternateName: "Click Cargo",
      url: SITE_URL,
      logo: absoluteUrl("/icon-512.png"),
      email: "clickcargoarg@gmail.com",
      description:
        "Plataforma argentina que conecta a quien necesita enviar una carga con transportistas, fleteros, comisionistas y flotas de camiones de todo el país.",
      areaServed: { "@type": "Country", name: "Argentina" },
      knowsLanguage: "es-AR",
      sameAs: [PLAY_STORE_URL, ...PERFILES_SOCIALES],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#sitio`,
      name: "ClickCargo",
      url: SITE_URL,
      inLanguage: "es-AR",
      publisher: { "@id": organizacion },
    },
    {
      "@type": "MobileApplication",
      name: "ClickCargo",
      url: SITE_URL,
      operatingSystem: "ANDROID",
      applicationCategory: "BusinessApplication",
      installUrl: PLAY_STORE_URL,
      offers: { "@type": "Offer", price: 0, priceCurrency: "ARS" },
      publisher: { "@id": organizacion },
    },
  ];

  if (pagina) {
    const url = absoluteUrl(pagina.path);
    graph.push(
      {
        "@type": "Service",
        name: pagina.nombre,
        description: pagina.descripcion,
        serviceType: pagina.tipoServicio,
        url,
        provider: { "@id": organizacion },
        areaServed: { "@type": "Country", name: "Argentina" },
        audience: { "@type": "Audience", audienceType: pagina.publico },
      },
      {
        "@type": "FAQPage",
        url,
        inLanguage: "es-AR",
        mainEntity: pagina.preguntas.map(({ pregunta, respuesta }) => ({
          "@type": "Question",
          name: pregunta,
          acceptedAnswer: { "@type": "Answer", text: respuesta },
        })),
      },
    );
  }

  const data = { "@context": "https://schema.org", "@graph": graph };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
