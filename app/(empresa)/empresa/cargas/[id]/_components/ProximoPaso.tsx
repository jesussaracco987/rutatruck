import type { ReactNode } from "react";

export type Tono = "accion" | "espera" | "ok" | "alerta" | "neutro";

const TONOS: Record<Tono, { fondo: string; borde: string; etiqueta: string; titulo: string; texto: string }> = {
  // Te toca a vos: hay algo para hacer ahora.
  accion: { fondo: "#FFF7ED", borde: "#FDBA74", etiqueta: "#C2410C", titulo: "#7C2D12", texto: "#9A3412" },
  // Le toca a otro: no hace falta hacer nada.
  espera: { fondo: "#EFF6FF", borde: "#BFDBFE", etiqueta: "#1D4ED8", titulo: "#1E3A8A", texto: "#1E40AF" },
  ok: { fondo: "#F0FDF4", borde: "#BBF7D0", etiqueta: "#15803D", titulo: "#14532D", texto: "#166534" },
  alerta: { fondo: "#FEF2F2", borde: "#FECACA", etiqueta: "#B91C1C", titulo: "#7F1D1D", texto: "#991B1B" },
  neutro: { fondo: "#F9FAFB", borde: "#E5E7EB", etiqueta: "#4B5563", titulo: "#111827", texto: "#374151" },
};

/**
 * La tarjeta de arriba del detalle de una carga: en qué estado está, qué pasa
 * ahora y un solo botón principal según el momento. Lo demás (editar,
 * repetir, cancelar) queda abajo, en "Más opciones". Sale de la prueba con una
 * clienta: lo que más costaba era saber, en cada pantalla, qué hacer ahora.
 */
export default function ProximoPaso({
  tono,
  etiqueta,
  titulo,
  children,
  accion,
  secundaria,
}: {
  tono: Tono;
  /** "Te toca a vos", "En viaje", "Finalizada"… */
  etiqueta: string;
  titulo: string;
  children?: ReactNode;
  accion?: ReactNode;
  secundaria?: ReactNode;
}) {
  const c = TONOS[tono];
  return (
    <section
      className="rounded-2xl border-2 p-5 mb-6"
      style={{ backgroundColor: c.fondo, borderColor: c.borde }}
      aria-label="Próximo paso"
    >
      <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: c.etiqueta }}>
        {etiqueta}
      </p>
      <h2 className="mt-1 text-lg font-bold leading-snug" style={{ color: c.titulo }}>
        {titulo}
      </h2>
      {children && (
        <div className="mt-1.5 text-sm leading-relaxed space-y-1" style={{ color: c.texto }}>
          {children}
        </div>
      )}
      {accion && <div className="mt-4">{accion}</div>}
      {secundaria && <div className="mt-3 text-sm">{secundaria}</div>}
    </section>
  );
}

/** Botón principal que lleva a otra parte de la página o a otra pantalla. */
export function BotonPaso({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl font-semibold text-base transition-opacity hover:opacity-90"
      style={{ backgroundColor: "var(--primary)", color: "#FFFFFF" }}
    >
      {children}
    </a>
  );
}
