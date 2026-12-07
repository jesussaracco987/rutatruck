import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { leerTokenBajaEmail } from "@/lib/email-baja";

/**
 * Baja en un clic (RFC 8058): Gmail y otros clientes hacen POST a la URL del
 * header List-Unsubscribe cuando el usuario toca "Anular suscripción". Solo
 * POST: un GET lo dispararían los escáneres de links que abren todo lo que
 * llega en un email.
 */
export async function POST(req: NextRequest) {
  const userId = leerTokenBajaEmail(req.nextUrl.searchParams.get("t"));
  if (!userId) return NextResponse.json({ error: "Link inválido" }, { status: 400 });
  await db.user.updateMany({ where: { id: userId }, data: { emailNuevasCargas: false } });
  return NextResponse.json({ ok: true });
}
