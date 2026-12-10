import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/dal";
import { isEmpresa } from "@/lib/roles";
import { crearOfertaPrivada } from "@/lib/services/carga.service";
import { tituloAutomatico } from "@/lib/tipos-carga";

function texto(v: unknown, max: number): string | null {
  return typeof v === "string" ? v.trim().slice(0, max) || null : null;
}

function coord(v: unknown, limite: number): number | null {
  return typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= limite ? v : null;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session || !isEmpresa(session.role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { id: transportistaId } = await params;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido" }, { status: 400 });
  }

  const origen = texto(body.origen, 120);
  const destino = texto(body.destino, 120);
  const tipoCarga = texto(body.tipoCarga, 60);
  const fechaCarga = typeof body.fechaCarga === "string" ? new Date(body.fechaCarga) : null;
  if (!origen || !destino || !tipoCarga || !fechaCarga || Number.isNaN(fechaCarga.getTime())) {
    return NextResponse.json({ error: "Faltan campos obligatorios" }, { status: 400 });
  }
  const presupuesto = typeof body.presupuesto === "number" && Number.isFinite(body.presupuesto) ? body.presupuesto : null;

  const result = await crearOfertaPrivada(session.userId, transportistaId, {
    // El título es opcional: si no lo escriben, se arma con el tipo y el tramo.
    titulo: texto(body.titulo, 120) ?? tituloAutomatico(tipoCarga, origen, destino),
    origen,
    destino,
    origenLat: coord(body.origenLat, 90),
    origenLng: coord(body.origenLng, 180),
    destinoLat: coord(body.destinoLat, 90),
    destinoLng: coord(body.destinoLng, 180),
    tipoCarga,
    tipoCargaDetalle: texto(body.tipoCargaDetalle, 120),
    fechaCarga,
    presupuesto,
    descripcion: texto(body.descripcion, 2000),
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ id: result.cargaId }, { status: 201 });
}
