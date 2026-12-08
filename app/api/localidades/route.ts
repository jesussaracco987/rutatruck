import { NextRequest, NextResponse } from "next/server";
import { buscarLocalidades, localidadExacta } from "@/lib/localidades";

/**
 * Autocompletado de localidades (público: lo usan el registro y el chat de
 * publicar, sin sesión). `?q=ros` devuelve sugerencias; con `&exacto=1`, la
 * localidad con ese nombre o ninguna.
 */
export function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 100);
  const localidades = req.nextUrl.searchParams.get("exacto")
    ? [localidadExacta(q)].filter((l) => l !== null)
    : buscarLocalidades(q);
  return NextResponse.json(
    { localidades },
    { headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400" } },
  );
}
