"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatHora } from "@/lib/fechas";
import { precioPorTonelada, formatPrecioOferta, type CargaParaPrecio } from "@/lib/precio";

interface Props {
  cargaId: number;
  miPostulacion: {
    id: number;
    estado: string;
    mensaje: string | null;
    precioOfrecido?: number | null;
    horaPropuesta?: string | null;
    grupoLiderId?: number | null;
  } | null;
  contactoDefecto: { email: string; telefono: string };
  /** Vehículos que le faltan a la convocatoria: es el máximo que puede ofrecer una flota. */
  cantidadCamiones?: number;
  esFlota?: boolean;
  pesoUnidad?: string | null;
  /** Tipo y peso de la carga: definen si el precio es por tonelada o por el viaje. */
  cargaPrecio?: CargaParaPrecio;
  /** Hora de carga que fijó quien publica ("HH:MM"), si la puso. */
  horaCarga?: string | null;
  emailVerified?: boolean;
  /** Mientras no hay comisión, postularse abre el chat con el cliente (ver lib/match.ts). */
  chatPrevio?: boolean;
  /** Llegó con el link de invitación de un grupo: se suma a la postulación de ese líder. */
  grupo?: { token: string; liderNombre: string };
}

export default function PostularseButton({ cargaId, miPostulacion, contactoDefecto, cantidadCamiones = 1, esFlota = false, cargaPrecio = {}, horaCarga = null, emailVerified = true, chatPrevio = false, grupo }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dateConflict, setDateConflict] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [contactoEmail, setContactoEmail] = useState(contactoDefecto.email);
  const [contactoTelefono, setContactoTelefono] = useState(contactoDefecto.telefono);
  const [camionesCubiertos, setCamionesCubiertos] = useState("1");
  const [precioOfrecido, setPrecioOfrecido] = useState("");
  const [horaPropuesta, setHoraPropuesta] = useState(horaCarga ?? "");
  const porTonelada = precioPorTonelada(cargaPrecio);
  const labelPrecio = porTonelada ? "Tu precio por tonelada ($)" : "Tu precio por el viaje ($)";
  const horaCargaLabel = formatHora(horaCarga);

  if (miPostulacion) {
    const styleMap: Record<string, React.CSSProperties> = {
      PENDIENTE: { backgroundColor: "var(--primary-10)", borderColor: "var(--primary-20)", color: "var(--primary)" },
      ACEPTADA: { backgroundColor: "#4ADE801A", borderColor: "#4ADE8033", color: "#4ADE80" },
      RECHAZADA: { backgroundColor: "#FFFFFF0A", borderColor: "#E2E8E8", color: "#6B7280" },
    };
    const labelMap: Record<string, string> = {
      PENDIENTE: chatPrevio
        ? "Tu postulación está pendiente. Mientras el cliente decide, podés escribirle por el chat."
        : "Tu postulación está pendiente. El cliente te contactará si te selecciona.",
      ACEPTADA: "¡Fuiste seleccionado para esta carga! El cliente se pondrá en contacto.",
      RECHAZADA: "El cliente seleccionó otro transportista para esta carga.",
    };
    const cardStyle = styleMap[miPostulacion.estado] ?? styleMap.PENDIENTE;
    return (
      <div className="rounded-xl border p-4" style={cardStyle}>
        <p className="text-sm font-medium">{labelMap[miPostulacion.estado] ?? "Estado desconocido"}</p>
        {miPostulacion.mensaje && (
          <p className="text-xs mt-1 opacity-70">Tu mensaje: "{miPostulacion.mensaje}"</p>
        )}
        {(miPostulacion.precioOfrecido != null || miPostulacion.horaPropuesta) && (
          <p className="text-xs mt-1 opacity-80">
            Tu oferta:{" "}
            {[
              miPostulacion.precioOfrecido != null ? formatPrecioOferta(miPostulacion.precioOfrecido, cargaPrecio) : null,
              miPostulacion.horaPropuesta ? `carga a las ${formatHora(miPostulacion.horaPropuesta)}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
        {miPostulacion.estado === "PENDIENTE" && (
          <EditarOferta
            postulacionId={miPostulacion.id}
            precioInicial={miPostulacion.precioOfrecido ?? null}
            horaInicial={miPostulacion.horaPropuesta ?? null}
            labelPrecio={labelPrecio}
          />
        )}
      </div>
    );
  }

  if (!emailVerified) {
    return (
      <div
        className="rounded-xl border p-5"
        style={{ backgroundColor: "#FFFBEB", borderColor: "#FDE68A" }}
      >
        <p className="text-sm font-bold" style={{ color: "#92400E" }}>
          Verificá tu email antes de postularte
        </p>
        <p className="text-sm mt-1" style={{ color: "#B45309" }}>
          Para postularte a una carga primero necesitás verificar tu email. Es rápido, te enviamos un código.
        </p>
        <Link
          href="/transportista/cuenta"
          className="inline-flex items-center gap-2 mt-4 font-semibold rounded-xl px-5 py-3 text-sm transition-opacity hover:opacity-90"
          style={{ backgroundColor: "#92400E", color: "#FFFFFF" }}
        >
          Verificar email
        </Link>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDateConflict(false);
    setPending(true);
    try {
      const res = await fetch("/api/postulaciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cargaId,
          mensaje: mensaje || undefined,
          contactoEmail: contactoEmail.trim() || null,
          contactoTelefono,
          camionesCubiertos: esFlota ? Math.max(1, parseInt(camionesCubiertos) || 1) : 1,
          precioOfrecido: precioOfrecido ? parseFloat(precioOfrecido) : undefined,
          horaPropuesta: horaPropuesta || undefined,
          grupo: grupo?.token,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "DATE_CONFLICT") {
          setDateConflict(true);
          setPending(false);
          return;
        }
        if (data.code === "EMAIL_NOT_VERIFIED") {
          router.push("/transportista/cuenta");
          return;
        }
        throw new Error(data.error ?? "Error al postularse");
      }
      router.push(`/transportista/cargas/${cargaId}/exito`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error inesperado");
      setPending(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border px-3 py-2.5 text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[var(--primary)] focus:border-transparent text-sm";
  const inputStyle = { backgroundColor: "#F9FAFB", borderColor: "#E2E8E8" };
  const labelClass = "block text-sm font-medium mb-1";
  const labelStyle = { color: "#9CA3AF" };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border p-6"
      style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8E8" }}
    >
      <h2 className="font-medium text-gray-900 mb-1">
        {grupo ? `Sumarme al grupo de ${grupo.liderNombre}` : "Postularme a esta carga"}
      </h2>
      <p className="text-sm mb-4" style={{ color: "#6B7280" }}>
        {grupo
          ? "Te sumás a su postulación: quien publica los acepta juntos y coordinan en el chat del grupo. Pagás tu propia comisión."
          : chatPrevio
          ? "Al postularte se abre un chat con el cliente para consultar lo que necesites."
          : "Si el cliente te elige, se habilitan el chat y sus datos de contacto."}
      </p>

      <div className="space-y-4 mb-4">
        {esFlota && cantidadCamiones > 1 && (
          <div>
            <label className={labelClass} style={labelStyle}>
              ¿Cuántos vehículos podés cubrir? *{" "}
              <span className="text-xs" style={{ color: "#6B7280" }}>(faltan {cantidadCamiones})</span>
            </label>
            <input
              type="number"
              required
              min="1"
              max={cantidadCamiones}
              value={camionesCubiertos}
              onChange={(e) => setCamionesCubiertos(e.target.value)}
              className={inputClass}
              style={inputStyle}
            />
          </div>
        )}
        <div>
          <label className={labelClass} style={labelStyle}>
            {/* Quien entra con el teléfono puede no tener email: ahí es opcional. */}
            Email de contacto {contactoDefecto.email ? "*" : <span className="text-xs" style={{ color: "#6B7280" }}>(opcional)</span>}
          </label>
          <input
            type="email"
            required={!!contactoDefecto.email}
            value={contactoEmail}
            onChange={(e) => setContactoEmail(e.target.value)}
            className={inputClass}
            style={inputStyle}
            placeholder="tu@email.com"
          />
        </div>

        <div>
          <label className={labelClass} style={labelStyle}>
            Teléfono de contacto *
          </label>
          <input
            type="tel"
            required
            value={contactoTelefono}
            onChange={(e) => setContactoTelefono(e.target.value)}
            className={inputClass}
            style={inputStyle}
            placeholder="Ej: +54 9 351 000-0000"
          />
        </div>

        <div>
          <label className={labelClass} style={labelStyle}>
            Hora en que podés cargar{" "}
            <span className="text-xs" style={{ color: "#6B7280" }}>
              {horaCargaLabel ? `(el cliente pide ${horaCargaLabel})` : "(opcional)"}
            </span>
          </label>
          <input
            type="time"
            value={horaPropuesta}
            onChange={(e) => setHoraPropuesta(e.target.value)}
            className={inputClass}
            style={{ ...inputStyle, colorScheme: "light" }}
          />
        </div>

        <div>
          <label className={labelClass} style={labelStyle}>
            {labelPrecio}{" "}
            <span className="text-xs" style={{ color: "#6B7280" }}>(opcional — lo podés cambiar después)</span>
          </label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={precioOfrecido}
            onChange={(e) => setPrecioOfrecido(e.target.value)}
            className={inputClass}
            style={inputStyle}
            placeholder="Ej: 5000"
          />
        </div>

        <div>
          <label className={labelClass} style={labelStyle}>
            Mensaje para el cliente (opcional)
          </label>
          <textarea
            value={mensaje}
            onChange={(e) => setMensaje(e.target.value)}
            rows={3}
            className={inputClass}
            style={inputStyle}
            placeholder="Presentate brevemente, indicá tu experiencia o disponibilidad..."
          />
        </div>
      </div>

      {dateConflict && (
        <div
          className="rounded-xl border px-4 py-3 mb-4"
          style={{ backgroundColor: "#FFF7ED", borderColor: "#FED7AA" }}
        >
          <p className="text-sm font-bold mb-1" style={{ color: "#92400E" }}>
            🚛 Tenés un viaje activo en esta fecha
          </p>
          <p className="text-sm" style={{ color: "#B45309" }}>
            Completá tus cargas en viaje antes de postularte a nuevas cargas en la misma fecha.
          </p>
        </div>
      )}
      {error && (
        <p className="text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-2 mb-4">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full flex items-center justify-center gap-2 font-semibold rounded-xl px-6 py-4 text-base transition-opacity hover:opacity-90 cursor-pointer disabled:opacity-60"
        style={{ backgroundColor: "var(--primary)", color: "#FFFFFF" }}
      >
        {pending ? "Enviando..." : "Enviar postulación"}
      </button>
    </form>
  );
}

/** Cambiar precio u hora mientras quien publica no eligió (después de consultar por el chat). */
function EditarOferta({
  postulacionId,
  precioInicial,
  horaInicial,
  labelPrecio,
}: {
  postulacionId: number;
  precioInicial: number | null;
  horaInicial: string | null;
  labelPrecio: string;
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [precio, setPrecio] = useState(precioInicial != null ? String(precioInicial) : "");
  const [hora, setHora] = useState(horaInicial ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="mt-3 text-xs font-semibold underline underline-offset-2"
        style={{ color: "inherit" }}
      >
        {precioInicial != null ? "Actualizar mi oferta" : "Agregar precio u hora"}
      </button>
    );
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await fetch(`/api/postulaciones/${postulacionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ precioOfrecido: precio === "" ? null : parseFloat(precio), horaPropuesta: hora || null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "No se pudo actualizar");
      setAbierto(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado");
    } finally {
      setPending(false);
    }
  }

  const campo = "w-full rounded-lg border px-3 py-2 text-sm text-gray-900 bg-white";
  return (
    <form onSubmit={guardar} className="mt-3 space-y-2">
      <label className="block text-xs font-medium">
        {labelPrecio}
        <input type="number" min="0" step="0.01" value={precio} onChange={(e) => setPrecio(e.target.value)} className={campo} style={{ borderColor: "#E2E8E8" }} />
      </label>
      <label className="block text-xs font-medium">
        Hora en que podés cargar
        <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} className={campo} style={{ borderColor: "#E2E8E8", colorScheme: "light" }} />
      </label>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="flex-1 rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-60"
          style={{ backgroundColor: "var(--primary)", color: "#FFFFFF" }}
        >
          {pending ? "Guardando..." : "Guardar oferta"}
        </button>
        <button type="button" onClick={() => setAbierto(false)} className="rounded-lg px-3 py-2 text-sm" style={{ color: "#6B7280" }}>
          Cancelar
        </button>
      </div>
      <p className="text-[11px] opacity-70">Le avisamos al cliente del cambio.</p>
    </form>
  );
}
