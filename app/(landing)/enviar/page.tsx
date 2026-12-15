import type { Metadata } from "next";
import Landing from "../_components/Landing";
import { OG_IMAGE, absoluteUrl } from "@/lib/site";

// El contador de días de la promo depende de la fecha: sin esto quedaría
// congelado en el valor del último deploy.
export const revalidate = 3600;

const title = "Fletes, mudanzas y envío de cargas en Argentina | ClickCargo";
const description =
  "¿Necesitás un flete? Publicá tu carga, mudanza o envío y recibí ofertas de transportistas, fleteros y comisionistas de la zona. Elegí por reputación y coordiná por chat.";

export const metadata: Metadata = {
  title,
  description,
  keywords: [
    "flete",
    "fletes",
    "conseguir flete",
    "flete barato",
    "fletes en Argentina",
    "envío de cargas",
    "transporte de cargas",
    "mudanzas",
    "flete de mudanza",
    "enviar mercadería",
    "envío de pallets",
    "comisionistas",
    "encomiendas",
    "camión para cargas",
    "cotizar flete",
  ],
  alternates: { canonical: absoluteUrl("/enviar") },
  openGraph: {
    title,
    description,
    url: absoluteUrl("/enviar"),
    siteName: "ClickCargo",
    locale: "es_AR",
    type: "website",
    images: [OG_IMAGE],
  },
};

export default function EnviarPage() {
  return <Landing variant="empresa" />;
}
