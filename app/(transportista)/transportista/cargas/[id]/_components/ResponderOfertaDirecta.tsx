"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

/**
 * Oferta directa: el cliente ya eligió a este transportista, así que no hay
 * postulación. Acepta (y pasa al pago de la comisión, o directo al viaje en el
 * período gratis) o la rechaza.
 */
export default function ResponderOfertaDirecta({
  cargaId,
  clienteNombre,
}: {
  cargaId: number;
  clienteNombre: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirmandoRechazo, setConfirmandoRechazo] = useState(false);
  const [error, setError] = useState("");

  function responder(accion: "aceptar" | "rechazar") {
    setError("");
    startTransition(async () => {
      try {
        const res = await fetch(`/api/cargas/${cargaId}/responder-privada`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accion }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setError(data.error ?? "No se pudo responder. Intentá de nuevo.");
          return;
        }
        if (accion === "aceptar") router.refresh();
        else router.push("/transportista/cargas");
      } catch {
        setError("Error de red. Intentá de nuevo.");
      }
    });
  }

  return (
    <div
      className="rounded-xl border p-5"
      style={{ backgroundColor: "#F0FDF4", borderColor: "#86EFAC" }}
    >
      <h2 className="font-semibold" style={{ color: "#166534" }}>
        {clienteNombre} te quiere contratar
      </h2>
      <p className="text-sm mt-1 mb-4" style={{ color: "#374151" }}>
        Es una oferta directa para vos: no hace falta postularte. Si te sirve, aceptala.
      </p>

      {error && (
        <p className="text-sm font-medium mb-3" style={{ color: "#B91C1C" }}>
          {error}
        </p>
      )}

      {confirmandoRechazo ? (
        <div className="space-y-2">
          <p className="text-sm font-medium" style={{ color: "#374151" }}>
            ¿Rechazar la oferta? Le avisamos a {clienteNombre}.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setConfirmandoRechazo(false)}
              disabled={pending}
              className="py-3 rounded-xl text-sm font-semibold border"
              style={{ borderColor: "#D1D5DB", color: "#374151", backgroundColor: "#FFFFFF" }}
            >
              Volver
            </button>
            <button
              type="button"
              onClick={() => responder("rechazar")}
              disabled={pending}
              className="py-3 rounded-xl text-sm font-bold"
              style={{ backgroundColor: "#FEE2E2", color: "#991B1B", opacity: pending ? 0.6 : 1 }}
            >
              {pending ? "Rechazando..." : "Sí, rechazar"}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => responder("aceptar")}
            disabled={pending}
            className="flex-1 py-3 rounded-xl text-sm font-bold text-white"
            style={{ backgroundColor: "var(--primary)", opacity: pending ? 0.6 : 1 }}
          >
            {pending ? "Aceptando..." : "✓ Aceptar viaje"}
          </button>
          <button
            type="button"
            onClick={() => setConfirmandoRechazo(true)}
            disabled={pending}
            className="px-4 py-3 rounded-xl text-sm font-semibold border"
            style={{ borderColor: "#D1D5DB", color: "#6B7280", backgroundColor: "#FFFFFF" }}
          >
            Rechazar
          </button>
        </div>
      )}
    </div>
  );
}
