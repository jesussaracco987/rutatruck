import Link from "next/link";

export type Modo = "asistente" | "formulario";

/**
 * Elige cómo publicar: contarlo con tus palabras o completar el formulario.
 * Los dos caminos tienen el mismo peso a propósito: para alguien nuevo, el
 * formulario no puede quedar escondido en un link chico. Son links: cada modo
 * tiene su URL y el navegador vuelve al que estaba.
 */
export default function ModoPublicacion({
  actual,
  hrefAsistente = "/empresa/cargas/nueva",
  hrefFormulario = "/empresa/cargas/nueva?modo=formulario",
}: {
  actual: Modo;
  hrefAsistente?: string;
  hrefFormulario?: string;
}) {
  const opciones: { modo: Modo; label: string; detalle: string; href: string }[] = [
    { modo: "asistente", label: "Contá tu envío", detalle: "Escribilo o mandá un audio", href: hrefAsistente },
    { modo: "formulario", label: "Completá el formulario", detalle: "Campo por campo", href: hrefFormulario },
  ];
  return (
    <nav aria-label="Cómo publicar" className="mb-6 grid grid-cols-2 gap-1 rounded-xl border bg-white p-1" style={{ borderColor: "#E2E8E8" }}>
      {opciones.map((o) => {
        const activo = o.modo === actual;
        return (
          <Link
            key={o.modo}
            href={o.href}
            replace
            aria-current={activo ? "page" : undefined}
            className="rounded-lg px-3 py-2.5 text-center transition-colors"
            style={activo ? { backgroundColor: "var(--primary)", color: "#FFFFFF" } : { color: "#374151" }}
          >
            <span className="block text-sm font-semibold">{o.label}</span>
            <span className="block text-[11px]" style={{ opacity: 0.75 }}>{o.detalle}</span>
          </Link>
        );
      })}
    </nav>
  );
}
