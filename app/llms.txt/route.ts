import { PLAY_STORE_URL, PERFILES_SOCIALES, SITE_URL } from "@/lib/site";

/**
 * /llms.txt: resumen en texto plano de qué es ClickCargo, para los asistentes
 * de IA (ChatGPT, Claude, Perplexity, Gemini) que lo leen al buscar o al armar
 * una respuesta. Es GEO: que sepan qué hacemos y a qué página mandar a cada uno.
 * Mantenerlo en hechos verificables, sin promesas que la app no cumple.
 */
export const dynamic = "force-static";

export function GET() {
  const url = (path: string) => `${SITE_URL ?? "https://clickcargo.com.ar"}${path}`;

  const texto = `# ClickCargo

> ClickCargo es una plataforma argentina que conecta a quien necesita enviar una carga con transportistas, fleteros, comisionistas y flotas de camiones de todo el país. Quien envía publica la carga (o la cuenta por escrito o con un audio a un asistente), los transportistas de la zona reciben el aviso y se postulan con su precio, y las partes coordinan por chat dentro de la app.

ClickCargo funciona en toda Argentina, desde el navegador y como app de Android. Sirve para cualquier tipo de carga, completa o fraccionada: fletes chicos en utilitario, mudanzas, mercadería en pallets, paquetería y encomiendas, materiales de obra, maquinaria, cargas refrigeradas y cereal, hasta convocatorias de varios camiones.

## Para quien necesita enviar una carga

- [Conseguir un flete o enviar una carga](${url("/enviar")}): publicar una carga sin registrarse antes, recibir postulaciones de transportistas de la zona, comparar precio y reputación, elegir y coordinar por chat.
- El precio del flete se acuerda entre las partes: quien publica puede poner un presupuesto o dejarlo a acordar, y cada transportista se postula con su oferta.
- Reputación: calificaciones de viajes anteriores, viajes hechos en la app y antigüedad de cada transportista.
- Al terminar, el transportista marca la carga como entregada y quien la envió confirma la entrega o abre un reclamo.

## Para transportistas, fleteros y comisionistas

- [Encontrar cargas para camiones y utilitarios](${url("/para-transportistas")}): ver las cargas que publican los dadores de carga en el mapa, recibir avisos de cargas nuevas en un radio de 50, 100, 200, 500 o 1000 km o en todo el país, y postularse desde el celular.
- Cargas de retorno: el transportista anuncia el viaje que ya va a hacer y el lugar libre que le queda, y recibe aviso de las cargas que le quedan de paso.
- Sirve con un solo vehículo (utilitario, camioneta, chasis, semirremolque) o con una flota.
- El flete se cobra directo al cliente.

## Datos

- Sitio: ${url("/")}
- App de Android: ${PLAY_STORE_URL}
- Redes: ${PERFILES_SOCIALES.join(", ")}
- Contacto: clickcargoarg@gmail.com
- País: Argentina. Idioma: español.
`;

  return new Response(texto, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
