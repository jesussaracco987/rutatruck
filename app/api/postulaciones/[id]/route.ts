import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/dal";
import { isTransportista } from "@/lib/roles";
import { actualizarOferta } from "@/lib/services/postulacion.service";

/** El transportista cambia precio u hora de su postulación pendiente. */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!isTransportista(session.role)) return NextResponse.json({ error: "Solo transportistas" }, { status: 403 });

  const { id } = await params;
  const postulacionId = parseInt(id);
  if (isNaN(postulacionId)) return NextResponse.json({ error: "ID inválido" }, { status: 400 });

  let body: { precioOfrecido?: unknown; horaPropuesta?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido" }, { status: 400 });
  }

  const precio =
    body.precioOfrecido === null || body.precioOfrecido === undefined || body.precioOfrecido === ""
      ? null
      : Number(body.precioOfrecido);

  const result = await actualizarOferta(session.userId, postulacionId, {
    precioOfrecido: precio,
    horaPropuesta: typeof body.horaPropuesta === "string" ? body.horaPropuesta : null,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });

  return NextResponse.json({ ok: true });
}
