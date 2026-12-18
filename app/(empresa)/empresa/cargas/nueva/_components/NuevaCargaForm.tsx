"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import LogoClickCargo from "@/app/_components/LogoClickCargo";
import { enviarEvento } from "@/app/_components/Analytics";
import LocationAutocomplete from "./LocationAutocomplete";
import { TIPOS_CARGA, TIPO_CARGA_LABELS, placeholderDetalleCarga } from "@/lib/tipos-carga";
import { formatFechaDia, formatHora } from "@/lib/fechas";
import { DRAFT_FORMULARIO_KEY } from "@/lib/chat-carga";
import { VEHICULOS_SUGERIDOS } from "@/lib/vehiculos";

const DRAFT_KEY = DRAFT_FORMULARIO_KEY;

interface ContactoDefecto {
  nombre: string;
  email: string;
  telefono: string;
}

type Fields = {
  origen: string;
  origenLat: string;
  origenLng: string;
  destino: string;
  destinoLat: string;
  destinoLng: string;
  tipoCarga: string;
  tipoCargaDetalle: string;
  peso: string;
  pesoUnidad: string;
  cantidadCamiones: string;
  presupuesto: string;
  fechaCarga: string;
  fechaCupo: string;
  horaCarga: string;
  preferenciaCamion: string;
  descripcion: string;
  contactoNombre: string;
  contactoTelefono: string;
  contactoEmail: string;
};

function makeDefaults(c: ContactoDefecto): Fields {
  return {
    origen: "",
    origenLat: "",
    origenLng: "",
    destino: "",
    destinoLat: "",
    destinoLng: "",
    tipoCarga: "",
    tipoCargaDetalle: "",
    peso: "",
    pesoUnidad: "tonelada",
    cantidadCamiones: "1",
    presupuesto: "",
    fechaCarga: "",
    fechaCupo: "",
    horaCarga: "",
    preferenciaCamion: "",
    descripcion: "",
    contactoNombre: c.nombre,
    contactoTelefono: c.telefono,
    contactoEmail: c.email,
  };
}

export default function NuevaCargaForm({
  contactoDefecto,
  precioPublicacion,
  errorInicial,
  freeTier,
  invitado = false,
  selectorModo,
}: {
  /** En el panel, el selector para pasar al chat con el asistente. */
  selectorModo?: React.ReactNode;
  contactoDefecto: ContactoDefecto;
  precioPublicacion: number;
  errorInicial?: string;
  freeTier?: boolean;
  /**
   * Publicación sin cuenta (`/publicar`): pide además contraseña y términos, y
   * al publicar se crea la cuenta de empresa con los datos de contacto.
   */
  invitado?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(errorInicial ?? null);
  const [emailExistente, setEmailExistente] = useState(false);
  const [password, setPassword] = useState("");
  const [aceptaTerminos, setAceptaTerminos] = useState(false);
  const volverHref = invitado ? "/enviar" : "/empresa/dashboard";
  // Embudo de /publicar: cuántos empiezan a cargar el flete sin cuenta. El
  // final (sign_up + carga_publicada) lo registra el servidor.
  const iniciado = useRef(false);
  const alEmpezar = () => {
    if (!invitado || iniciado.current) return;
    iniciado.current = true;
    enviarEvento("publicacion_iniciada");
  };
  const [fields, setFields] = useState<Fields>(() =>
    makeDefaults(contactoDefecto),
  );
  const [presupuestoAcordar, setPresupuestoAcordar] = useState(false);
  // Paso de revisión: antes de publicar se ve un resumen de lo cargado, con
  // "Cambiar" en cada dato. El formulario sigue montado (oculto) para no
  // perder el estado de los buscadores de ubicación.
  const [revisando, setRevisando] = useState(false);
  const today = new Date().toISOString().split("T")[0];
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const saveRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const MEANINGFUL_KEYS: (keyof Fields)[] = ["origen", "destino", "tipoCarga", "descripcion"];

  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<Fields>;
        const hasMeaningful = MEANINGFUL_KEYS.some((k) => !!parsed[k]);
        if (hasMeaningful) {
          // Con cuenta, el contacto sale del perfil. Sin cuenta, lo que ya
          // escribió es lo único que hay.
          if (!invitado) {
            const contactKeysToSkip: (keyof Fields)[] = ["contactoNombre", "contactoTelefono", "contactoEmail"];
            contactKeysToSkip.forEach((k) => delete parsed[k]);
          }
          setFields((f) => ({ ...f, ...parsed }));
          setHasDraft(true);
        } else {
          localStorage.removeItem(DRAFT_KEY);
        }
      }
    } catch {}
    setDraftLoaded(true);
  }, [invitado]);

  useEffect(() => {
    if (!draftLoaded) return;
    if (saveRef.current) clearTimeout(saveRef.current);
    saveRef.current = setTimeout(() => {
      const hasMeaningful = MEANINGFUL_KEYS.some((k) => !!fields[k]);
      if (hasMeaningful) {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(fields));
      } else {
        localStorage.removeItem(DRAFT_KEY);
      }
    }, 500);
    return () => {
      if (saveRef.current) clearTimeout(saveRef.current);
    };
  }, [fields, draftLoaded]);

  function set(name: keyof Fields) {
    return (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) => setFields((f) => ({ ...f, [name]: e.target.value }));
  }

  function clearDraft() {
    localStorage.removeItem(DRAFT_KEY);
    setFields(makeDefaults(contactoDefecto));
    setHasDraft(false);
  }

  /** El submit del formulario (ya validado por el navegador) lleva al resumen, no publica. */
  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setEmailExistente(false);
    if (!fields.origen) { setError("Seleccioná el origen."); return; }
    if (!fields.destino) { setError("Seleccioná el destino."); return; }
    setRevisando(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /** Vuelve al formulario y lleva el foco al campo a corregir. */
  function cambiar(campo: string) {
    setRevisando(false);
    setTimeout(() => {
      const el = document.getElementById(campo);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus();
    }, 50);
  }

  async function publicar() {
    setError(null);
    setEmailExistente(false);
    setPending(true);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);

    let navigating = false;
    try {
      const res = await fetch(invitado ? "/api/cargas/invitado" : "/api/cargas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...fields,
          cantidadCamiones: fields.tipoCarga === "paqueteria" ? "1" : fields.cantidadCamiones,
          presupuesto: presupuestoAcordar ? "" : fields.presupuesto,
          ...(invitado ? { password, aceptaTerminos } : {}),
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const data = await res.json();
      if (!res.ok) {
        if (data.emailExistente) setEmailExistente(true);
        // Sin cuenta, la cuenta pudo crearse aunque la publicación falló: se
        // reintenta desde el panel, que restaura el borrador.
        if (data.cuentaCreada) {
          navigating = true;
          router.push("/empresa/cargas/nueva?modo=formulario");
        }
        throw new Error(data.error ?? "Error al crear la carga");
      }

      localStorage.removeItem(DRAFT_KEY);
      if (data.cargaId) {
        navigating = true;
        // Recién creada la cuenta, una carga completa levanta la sesión nueva
        // en todo el layout (menú, notificaciones).
        if (invitado) window.location.href = `/empresa/cargas/${data.cargaId}`;
        else router.push(`/empresa/cargas/${data.cargaId}`);
      } else if (data.url) {
        navigating = true;
        window.location.href = data.url;
      } else {
        throw new Error("Respuesta inesperada del servidor. Revisá en Mis cargas.");
      }
    } catch (err: unknown) {
      clearTimeout(timeout);
      const isAbort = err instanceof Error && err.name === "AbortError";
      const isNetwork = err instanceof Error && err.message === "Failed to fetch";
      const msg =
        isAbort || isNetwork
          ? "La conexión fue interrumpida. Revisá en Mis cargas si la carga fue publicada antes de volver a intentar."
          : err instanceof Error
            ? err.message
            : "Error inesperado";
      setError(msg);
      if (!navigating) setPending(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border px-3 py-2.5 text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[var(--primary)] focus:border-transparent text-sm";
  const inputStyle = { backgroundColor: "#F9FAFB", borderColor: "#E2E8E8" };
  const labelClass = "block text-sm font-medium mb-1";
  const labelStyle = { color: "#9CA3AF" };

  return (
    <div className="min-h-screen" style={{ backgroundColor: "#F2F5F5" }}>
      <header
        className="px-6 py-4 flex items-center justify-between border-b"
        style={{ backgroundColor: "#0A1A1A", borderColor: "#E2E8E8" }}
      >
        <Link href={invitado ? "/" : "/empresa/dashboard"}>
          <LogoClickCargo />
        </Link>
        {invitado && (
          <Link href="/login" className="text-sm font-semibold transition-opacity hover:opacity-80" style={{ color: "#FFFFFF" }}>
            Ingresar
          </Link>
        )}
      </header>

      <main className="max-w-3xl mx-auto px-6 py-10">
        <div className="mb-8">
          <Link
            href={volverHref}
            className="inline-flex items-center gap-2 mb-4 font-semibold text-sm transition-colors hover:opacity-80"
            style={{ color: "var(--primary)" }}
          >
            <span
              className="flex items-center justify-center w-8 h-8 rounded-full border-2"
              style={{ borderColor: "var(--primary)" }}
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2.5}
                  d="M15 19l-7-7 7-7"
                />
              </svg>
            </span>
            {invitado ? "Volver" : "Volver al panel"}
          </Link>
          <h1 className="text-3xl font-bold text-gray-900">
            Publicar nueva carga
          </h1>
          <p className="mt-1 text-sm" style={{ color: "#6B7280" }}>
            {invitado
              ? "No hace falta registrarse antes: completá la carga y con tus datos de contacto creamos tu cuenta al publicar."
              : freeTier
              ? "Completá los datos del envío. La carga quedará visible para transportistas de inmediato."
              : "Completá los datos del envío. Una vez procesado el pago de publicación, la carga quedará visible para transportistas."}
          </p>
        </div>

        {selectorModo}

        {hasDraft && (
          <div
            className="mb-4 flex items-center justify-between rounded-lg border px-4 py-2.5 text-sm"
            style={{
              backgroundColor: "var(--primary-5)",
              borderColor: "var(--primary-20)",
              color: "var(--primary)",
            }}
          >
            <span>Borrador restaurado</span>
            <button
              type="button"
              onClick={clearDraft}
              className="text-xs underline opacity-70 hover:opacity-100 cursor-pointer"
            >
              Limpiar
            </button>
          </div>
        )}

        {revisando && (() => {
          const unidad = fields.pesoUnidad === "kg" ? "kg" : fields.pesoUnidad === "bulto" ? "bultos" : "tn";
          const queSeLleva = [
            TIPO_CARGA_LABELS[fields.tipoCarga] ?? fields.tipoCarga,
            fields.tipoCargaDetalle,
            fields.peso ? `${fields.peso} ${unidad}` : null,
          ].filter(Boolean).join(" · ");
          const camiones = fields.tipoCarga === "paqueteria" ? 1 : Math.max(1, parseInt(fields.cantidadCamiones) || 1);
          const filas: { label: string; valor: string; campo: string }[] = [
            { label: "Origen", valor: fields.origen, campo: "origen" },
            { label: "Destino", valor: fields.destino, campo: "destino" },
            {
              label: "Fecha de carga",
              valor: fields.fechaCarga
                ? formatFechaDia(fields.fechaCarga) + (formatHora(fields.horaCarga) ? ` · ${formatHora(fields.horaCarga)}` : "")
                : "—",
              campo: "fechaCarga",
            },
            ...(fields.fechaCupo ? [{ label: "Fecha de entrega", valor: formatFechaDia(fields.fechaCupo), campo: "fechaCupo" }] : []),
            { label: "Qué se lleva", valor: queSeLleva || "—", campo: "tipoCarga" },
            ...(camiones > 1 ? [{ label: "Vehículos", valor: String(camiones), campo: "cantidadCamiones" }] : []),
            {
              label: "Presupuesto",
              valor: presupuestoAcordar || !fields.presupuesto ? "A acordar" : `${Number(fields.presupuesto).toLocaleString("es-AR")}`,
              campo: "presupuesto",
            },
            ...(fields.descripcion ? [{ label: "Descripción", valor: fields.descripcion, campo: "descripcion" }] : []),
            { label: "Contacto", valor: [fields.contactoNombre, fields.contactoTelefono].filter(Boolean).join(" · "), campo: "contactoNombre" },
          ];
          return (
            <section className="rounded-xl border p-6 space-y-4" style={{ backgroundColor: "#FFFFFF", borderColor: "var(--primary-20)" }}>
              <div>
                <h2 className="text-lg font-bold text-gray-900">Revisá tu carga antes de publicar</h2>
                <p className="mt-1 text-sm" style={{ color: "#6B7280" }}>
                  Así la van a ver los transportistas. Tocá &ldquo;Cambiar&rdquo; para corregir cualquier dato.
                </p>
              </div>
              <dl className="divide-y" style={{ borderColor: "#E2E8E8" }}>
                {filas.map((f) => (
                  <div key={f.label} className="flex items-start justify-between gap-3 py-2.5" style={{ borderColor: "#E2E8E8" }}>
                    <div className="min-w-0">
                      <dt className="text-xs font-medium" style={{ color: "#6B7280" }}>{f.label}</dt>
                      <dd className="text-sm font-medium text-gray-900 break-words">{f.valor}</dd>
                    </div>
                    <button
                      type="button"
                      onClick={() => cambiar(f.campo)}
                      className="flex-shrink-0 text-xs font-semibold underline underline-offset-2 cursor-pointer"
                      style={{ color: "var(--primary)" }}
                    >
                      Cambiar
                    </button>
                  </div>
                ))}
              </dl>
              {error && (
                <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
                  {error}
                  {emailExistente && (
                    <>
                      {". "}
                      <Link href="/login" className="font-semibold underline">
                        Ingresá con tu cuenta
                      </Link>{" "}
                      y entrá a Publicar carga: lo que completaste te va a estar esperando.
                    </>
                  )}
                </p>
              )}
              {!freeTier && (
                <p className="text-sm" style={{ color: "var(--primary)" }}>
                  Al publicar vas a ir a Mercado Pago para abonar la publicación: <strong>${precioPublicacion.toLocaleString("es-AR")}</strong>.
                </p>
              )}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setRevisando(false)}
                  disabled={pending}
                  className="text-sm font-semibold rounded-lg px-5 py-3 border cursor-pointer"
                  style={{ borderColor: "#E2E8E8", color: "#374151" }}
                >
                  Volver a editar
                </button>
                <button
                  type="button"
                  onClick={() => void publicar()}
                  disabled={pending}
                  className="font-semibold rounded-lg px-6 py-3 cursor-pointer disabled:opacity-60 text-sm"
                  style={{ backgroundColor: "var(--primary)", color: "var(--text-white)" }}
                >
                  {pending
                    ? "Publicando..."
                    : freeTier
                      ? invitado ? "Crear cuenta y publicar" : "Publicar carga"
                      : "Ir al pago"}
                </button>
              </div>
            </section>
          );
        })()}

        <form onSubmit={handleSubmit} onFocus={alEmpezar} className={`space-y-6 ${revisando ? "hidden" : ""}`}>
          <div
            className="rounded-xl border p-6 space-y-4"
            style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8E8" }}
          >
            <h2 className="font-medium text-gray-900">Datos de la carga</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="origen" className={labelClass} style={labelStyle}>
                  Origen *
                </label>
                <LocationAutocomplete
                  id="origen"
                  name="origen"
                  placeholder="Ej: Córdoba, Córdoba"
                  required
                  inputClass={inputClass}
                  inputStyle={inputStyle}
                  initialValue={fields.origen}
                  onValueChange={(v) =>
                    setFields((f) => ({ ...f, origen: v, origenLat: "", origenLng: "" }))
                  }
                  onLocationSelect={(loc) =>
                    setFields((f) => ({
                      ...f,
                      origen: loc.label,
                      origenLat: String(loc.lat),
                      origenLng: String(loc.lng),
                    }))
                  }
                />
              </div>
              <div>
                <label htmlFor="destino" className={labelClass} style={labelStyle}>
                  Destino *
                </label>
                <LocationAutocomplete
                  id="destino"
                  name="destino"
                  placeholder="Ej: Rosario, Santa Fe"
                  required
                  inputClass={inputClass}
                  inputStyle={inputStyle}
                  initialValue={fields.destino}
                  onValueChange={(v) =>
                    setFields((f) => ({ ...f, destino: v, destinoLat: "", destinoLng: "" }))
                  }
                  onLocationSelect={(loc) =>
                    setFields((f) => ({
                      ...f,
                      destino: loc.label,
                      destinoLat: String(loc.lat),
                      destinoLng: String(loc.lng),
                    }))
                  }
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="tipoCarga"
                className={labelClass}
                style={labelStyle}
              >
                Tipo de carga *
              </label>
              <select
                id="tipoCarga"
                name="tipoCarga"
                required
                value={fields.tipoCarga}
                onChange={(e) => {
                  const tipoCarga = e.target.value;
                  // Un paquete viaja en un solo vehículo y se pesa en kg.
                  setFields((f) => ({
                    ...f,
                    tipoCarga,
                    ...(tipoCarga === "paqueteria" && {
                      cantidadCamiones: "1",
                      ...(!f.peso && { pesoUnidad: "kg" }),
                    }),
                  }));
                }}
                className={inputClass}
                style={inputStyle}
              >
                <option
                  value=""
                  disabled
                  style={{ backgroundColor: "#F9FAFB" }}
                >
                  Seleccioná el tipo
                </option>
                {TIPOS_CARGA.map((t) => (
                  <option key={t.value} value={t.value} style={{ backgroundColor: "#F9FAFB" }}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            {fields.tipoCarga && (
              <div>
                <label
                  htmlFor="tipoCargaDetalle"
                  className={labelClass}
                  style={labelStyle}
                >
                  Especificación del tipo{" "}
                  <span className="text-xs" style={{ color: "#6B7280" }}>
                    (opcional)
                  </span>
                </label>
                <input
                  id="tipoCargaDetalle"
                  name="tipoCargaDetalle"
                  type="text"
                  value={fields.tipoCargaDetalle}
                  onChange={set("tipoCargaDetalle")}
                  className={inputClass}
                  style={inputStyle}
                  placeholder={placeholderDetalleCarga(fields.tipoCarga)}
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {fields.tipoCarga !== "paqueteria" && (
                <div>
                  <label htmlFor="cantidadCamiones" className={labelClass} style={labelStyle}>
                    ¿Cuántos vehículos necesitás? *
                  </label>
                  <input
                    id="cantidadCamiones"
                    name="cantidadCamiones"
                    type="number"
                    required
                    min="1"
                    step="1"
                    value={fields.cantidadCamiones}
                    onChange={set("cantidadCamiones")}
                    className={inputClass}
                    style={inputStyle}
                    placeholder="1"
                  />
                </div>
              )}
              <div>
                <label htmlFor="peso" className={labelClass} style={labelStyle}>
                  Peso estimado{" "}
                  <span className="text-xs" style={{ color: "#6B7280" }}>
                    (opcional)
                  </span>
                </label>
                <div className="flex gap-2">
                  <input
                    id="peso"
                    name="peso"
                    type="number"
                    step="0.1"
                    min="0"
                    value={fields.peso}
                    onChange={set("peso")}
                    className={inputClass}
                    style={inputStyle}
                    placeholder={fields.pesoUnidad === "kg" ? "Ej: 15" : "Ej: 28"}
                  />
                  <select
                    name="pesoUnidad"
                    value={fields.pesoUnidad}
                    onChange={set("pesoUnidad")}
                    className={inputClass}
                    style={{ ...inputStyle, minWidth: "120px", width: "auto" }}
                  >
                    <option value="tonelada">Tonelada</option>
                    <option value="kg">kg</option>
                    <option value="bulto">Bulto</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass} style={labelStyle}>
                  Presupuesto ofrecido
                </label>
                <div className="flex rounded-lg overflow-hidden border mb-2" style={{ borderColor: "#E2E8E8" }}>
                  <button
                    type="button"
                    onClick={() => setPresupuestoAcordar(false)}
                    className="flex-1 py-2 text-sm font-medium transition-colors"
                    style={!presupuestoAcordar
                      ? { backgroundColor: "var(--primary)", color: "#fff" }
                      : { backgroundColor: "#F9FAFB", color: "#6B7280" }}
                  >
                    Monto ($)
                  </button>
                  <button
                    type="button"
                    onClick={() => { setPresupuestoAcordar(true); setFields((f) => ({ ...f, presupuesto: "" })); }}
                    className="flex-1 py-2 text-sm font-medium transition-colors"
                    style={presupuestoAcordar
                      ? { backgroundColor: "var(--primary)", color: "#fff" }
                      : { backgroundColor: "#F9FAFB", color: "#6B7280" }}
                  >
                    A acordar
                  </button>
                </div>
                {!presupuestoAcordar && (
                <input
                  id="presupuesto"
                  name="presupuesto"
                  type="number"
                  step="0.01"
                  min="0"
                  value={fields.presupuesto}
                  onChange={set("presupuesto")}
                  className={inputClass}
                  style={inputStyle}
                  placeholder="Ej: 150000"
                />
                )}
              </div>
              <div>
                <label
                  htmlFor="preferenciaCamion"
                  className={labelClass}
                  style={labelStyle}
                >
                  Vehículo
                </label>
                <input
                  id="preferenciaCamion"
                  name="preferenciaCamion"
                  type="text"
                  list="vehiculos-sugeridos"
                  value={fields.preferenciaCamion}
                  onChange={set("preferenciaCamion")}
                  className={inputClass}
                  style={inputStyle}
                  placeholder="Ej: auto, SUV, camioneta, semirremolque..."
                />
                <datalist id="vehiculos-sugeridos">
                  {VEHICULOS_SUGERIDOS.map((v) => (
                    <option key={v} value={v} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="fechaCarga"
                  className={labelClass}
                  style={labelStyle}
                >
                  Fecha de carga *
                </label>
                <input
                  id="fechaCarga"
                  name="fechaCarga"
                  type="date"
                  required
                  min={today}
                  value={fields.fechaCarga}
                  onChange={(e) => {
                    const v = e.target.value;
                    setFields((f) => ({
                      ...f,
                      fechaCarga: v,
                      fechaCupo: f.fechaCupo && f.fechaCupo < v ? "" : f.fechaCupo,
                    }));
                  }}
                  className={inputClass}
                  style={{ ...inputStyle, colorScheme: "light" }}
                />
              </div>
              <div>
                <label
                  htmlFor="horaCarga"
                  className={labelClass}
                  style={labelStyle}
                >
                  Hora de carga <span className="text-xs font-normal" style={{ color: "#9CA3AF" }}>(opcional)</span>
                </label>
                <input
                  id="horaCarga"
                  name="horaCarga"
                  type="time"
                  value={fields.horaCarga ?? ""}
                  onChange={set("horaCarga")}
                  className={inputClass}
                  style={{ ...inputStyle, colorScheme: "light" }}
                />
              </div>
              <div>
                <label
                  htmlFor="fechaCupo"
                  className={labelClass}
                  style={labelStyle}
                >
                  Fecha de entrega
                </label>
                <input
                  id="fechaCupo"
                  name="fechaCupo"
                  type="date"
                  min={fields.fechaCarga || today}
                  value={fields.fechaCupo}
                  onChange={set("fechaCupo")}
                  className={inputClass}
                  style={{ ...inputStyle, colorScheme: "light" }}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="descripcion"
                className={labelClass}
                style={labelStyle}
              >
                Descripción adicional
              </label>
              <textarea
                id="descripcion"
                name="descripcion"
                rows={3}
                value={fields.descripcion}
                onChange={set("descripcion")}
                className={inputClass}
                style={inputStyle}
                placeholder="Condiciones especiales, instrucciones de carga, etc."
              />
            </div>
          </div>

          <div
            className="rounded-xl border p-6 space-y-4"
            style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8E8" }}
          >
            <h2 className="font-medium text-gray-900">Datos de contacto</h2>

            <div>
              <label
                htmlFor="contactoNombre"
                className={labelClass}
                style={labelStyle}
              >
                Nombre de contacto *
              </label>
              <input
                id="contactoNombre"
                name="contactoNombre"
                type="text"
                required
                value={fields.contactoNombre}
                onChange={set("contactoNombre")}
                className={inputClass}
                style={inputStyle}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="contactoTelefono"
                  className={labelClass}
                  style={labelStyle}
                >
                  Teléfono *
                </label>
                <input
                  id="contactoTelefono"
                  name="contactoTelefono"
                  type="tel"
                  required
                  value={fields.contactoTelefono}
                  onChange={set("contactoTelefono")}
                  className={inputClass}
                  style={inputStyle}
                  placeholder="Ej: +54 9 351 000-0000"
                />
              </div>
              <div>
                <label
                  htmlFor="contactoEmail"
                  className={labelClass}
                  style={labelStyle}
                >
                  Email *
                </label>
                <input
                  id="contactoEmail"
                  name="contactoEmail"
                  type="email"
                  required
                  value={fields.contactoEmail}
                  onChange={set("contactoEmail")}
                  className={inputClass}
                  style={inputStyle}
                />
              </div>
            </div>

            {invitado && (
              <>
                <div>
                  <label htmlFor="password" className={labelClass} style={labelStyle}>
                    Elegí una contraseña *
                  </label>
                  <input
                    id="password"
                    name="password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={inputClass}
                    style={inputStyle}
                    placeholder="Mínimo 6 caracteres"
                  />
                  <p className="mt-1 text-xs" style={{ color: "#6B7280" }}>
                    Con tu email y esta contraseña entrás después a ver las postulaciones.
                  </p>
                </div>

                {/* Links en pestaña nueva: navegar en la misma perdería lo ya cargado. */}
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    name="aceptaTerminos"
                    required
                    checked={aceptaTerminos}
                    onChange={(e) => setAceptaTerminos(e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded cursor-pointer flex-shrink-0"
                  />
                  <span className="text-sm" style={{ color: "#4B5563" }}>
                    Acepto los{" "}
                    <Link href="/terminos" target="_blank" className="font-semibold underline" style={{ color: "var(--primary)" }}>
                      Términos y Condiciones
                    </Link>{" "}
                    y la{" "}
                    <Link href="/politica-de-privacidad" target="_blank" className="font-semibold underline" style={{ color: "var(--primary)" }}>
                      Política de Privacidad
                    </Link>
                  </span>
                </label>
              </>
            )}
          </div>

          {error && (
            <p className="text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
              {error}
              {emailExistente && (
                <>
                  {". "}
                  <Link href="/login" className="font-semibold underline">
                    Ingresá con tu cuenta
                  </Link>{" "}
                  y entrá a Publicar carga: lo que completaste te va a estar esperando.
                </>
              )}
            </p>
          )}

          {!freeTier && (
            <div
              className="rounded-xl border px-4 py-3 text-sm"
              style={{
                backgroundColor: "var(--primary-5)",
                borderColor: "var(--primary-20)",
                color: "var(--primary)",
              }}
            >
              Al continuar serás redirigido a MercadoPago para abonar la tarifa
              de publicación de{" "}
              <strong>${precioPublicacion.toLocaleString("es-AR")}</strong>.
            </div>
          )}

          <div className="flex items-center justify-end gap-4">
            <Link
              href={volverHref}
              className="text-sm transition-colors"
              style={{ color: "#6B7280" }}
            >
              Cancelar
            </Link>
            <button
              type="submit"
              disabled={pending}
              className="font-medium rounded-lg px-6 py-2.5 transition-colors cursor-pointer disabled:opacity-60 text-sm"
              style={{
                backgroundColor: "var(--primary)",
                color: "var(--text-white)",
              }}
            >
              Revisar y publicar →
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
