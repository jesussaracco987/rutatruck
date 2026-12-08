import type { Metadata } from "next";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { leerTokenBajaEmail } from "@/lib/email-baja";

export const metadata: Metadata = {
  title: "Emails de cargas nuevas — ClickCargo",
  robots: { index: false },
};

/**
 * Destino del link "No quiero recibir más estos emails". La baja es con un
 * botón y no al abrir la página: los escáneres de links de los correos abren
 * todo lo que llega y darían de baja a cualquiera.
 */
export default async function BajaEmailsPage({
  searchParams,
}: {
  searchParams: Promise<{ t?: string }>;
}) {
  const { t } = await searchParams;
  const userId = leerTokenBajaEmail(t);
  const user = userId
    ? await db.user.findUnique({ where: { id: userId }, select: { emailNuevasCargas: true } })
    : null;

  async function cambiar(formData: FormData) {
    "use server";
    const id = leerTokenBajaEmail(formData.get("t"));
    if (!id) return;
    await db.user.updateMany({
      where: { id },
      data: { emailNuevasCargas: formData.get("accion") === "alta" },
    });
    revalidatePath("/baja-emails");
  }

  return (
    <main
      className="min-h-screen px-6 py-12 flex items-start justify-center"
      style={{ background: "var(--page-bg)", color: "var(--text)" }}
    >
      <div className="max-w-md w-full bg-white rounded-2xl shadow-sm px-8 py-10">
        <h1 className="text-2xl font-bold mb-4" style={{ color: "var(--primary)" }}>
          Emails de cargas nuevas
        </h1>
        {!user ? (
          <p style={{ color: "var(--text-secondary)" }}>
            El link no es válido. Podés cambiar esta opción desde{" "}
            <Link href="/transportista/cuenta" className="underline">
              Mi cuenta
            </Link>
            .
          </p>
        ) : (
          <form action={cambiar} className="space-y-4">
            <input type="hidden" name="t" value={t} />
            <p style={{ color: "var(--text-secondary)" }}>
              {user.emailNuevasCargas
                ? "Hoy te avisamos por email cuando se publica una carga nueva (como mucho uno por día)."
                : "Listo, ya no te mandamos emails de cargas nuevas. Las seguís viendo en la app y te llegan las notificaciones si las tenés activadas."}
            </p>
            <button
              type="submit"
              name="accion"
              value={user.emailNuevasCargas ? "baja" : "alta"}
              className="w-full py-3 rounded-xl font-semibold text-white text-sm"
              style={{ backgroundColor: "var(--primary)" }}
            >
              {user.emailNuevasCargas ? "No quiero recibir más estos emails" : "Volver a recibirlos"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
