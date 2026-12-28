/**
 * Cómo agregar la web a la pantalla de inicio en iPhone / iPad, mientras no
 * haya app en App Store. Los nombres de los botones son los de iOS en español
 * (Latinoamérica). El video se arma en "Clickcargo videos redes/07-instalar-en-iphone".
 */
const PASOS = [
  <>
    Tocá el botón{" "}
    <svg
      className="inline-block w-5 h-5 align-text-bottom"
      style={{ color: "#4ADE80" }}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      viewBox="0 0 24 24"
      role="img"
      aria-label="de tres líneas"
    >
      <path d="M4 6h16M4 12h16M4 18h9" />
    </svg>{" "}
    a la izquierda de la dirección
  </>,
  <>
    Elegí <strong className="text-white">Compartir</strong>
  </>,
  <>
    Bajá y tocá <strong className="text-white">Agregar a Inicio</strong>
  </>,
  <>
    Confirmá con <strong className="text-white">Agregar</strong>
  </>,
];

export default function InstalarEnIphone() {
  return (
    <div className="w-full text-left">
      <video
        src="/videos/instalar-en-iphone.mp4"
        poster="/videos/instalar-en-iphone.jpg"
        controls
        playsInline
        preload="none"
        width={720}
        height={1280}
        aria-label="Video: cómo agregar ClickCargo a la pantalla de inicio del iPhone"
        className="block h-auto rounded-3xl border mx-auto mb-6"
        style={{ borderColor: "#1C3030", width: "min(100%, 300px)" }}
      />

      <div
        className="w-full rounded-xl px-4 py-4"
        style={{ backgroundColor: "#0C1A1A", border: "1px solid #1C3030" }}
      >
        <p className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: "#9CA3AF" }}>
          Instalar en iPhone / iPad
        </p>
        <ol className="space-y-2 text-sm list-decimal pl-5" style={{ color: "#D1D5DB" }}>
          {PASOS.map((paso, i) => (
            <li key={i}>{paso}</li>
          ))}
        </ol>
        <p className="text-xs mt-4 leading-relaxed" style={{ color: "#9CA3AF" }}>
          ¿Ves el botón Compartir (un cuadrado con una flecha hacia arriba) en la barra de Safari? Tocalo
          directamente. Si no aparece Agregar a Inicio, bajá hasta el final de la lista y entrá en Editar acciones.
        </p>
      </div>
    </div>
  );
}
