import type { Metadata } from "next";
import Landing from "../_components/Landing";
import { OG_IMAGE, absoluteUrl } from "@/lib/site";

// El contador de días de la promo depende de la fecha: sin esto quedaría
// congelado en el valor del último deploy.
export const revalidate = 3600;

const title = "Cargas para camiones y dadores de carga en Argentina | ClickCargo";
const description =
  "Página para buscar cargas para camiones: encontrá dadores de carga cerca tuyo y cargas de retorno, recibí avisos por zona y postulate con tu precio desde el celular. Para utilitarios, camiones y flotas.";

export const metadata: Metadata = {
  title,
  description,
  keywords: [
    "cargas para camiones",
    "bolsa de cargas",
    "dadores de carga",
    "páginas para buscar cargas",
    "buscar cargas",
    "cargas de retorno",
    "viajes de vuelta",
    "cargas para fleteros",
    "trabajo para camioneros",
    "cargas para utilitarios",
    "comisionistas",
    "fletes para transportistas",
    "app de cargas",
    "cargas Argentina",
  ],
  alternates: { canonical: absoluteUrl("/para-transportistas") },
  openGraph: {
    title,
    description,
    url: absoluteUrl("/para-transportistas"),
    siteName: "ClickCargo",
    locale: "es_AR",
    type: "website",
    images: [OG_IMAGE],
  },
};

export default function ParaTransportistasPage() {
  return <Landing variant="transportista" />;
}
