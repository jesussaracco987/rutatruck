import Link from "next/link";
import { db } from "@/lib/db";
import { verifySession } from "@/lib/dal";
import { formatFechaHoraArgentina, formatHaceDias } from "@/lib/fechas";
import { TIPOS_CUENTA } from "@/lib/services/alta-admin.service";
import AltaCuentaForm from "./_components/AltaCuentaForm";

const ROL_LABEL: Record<string, string> = {
  EMPRESA: "Publica cargas",
  TRANSPORTISTA: "Transportista",
  TRANSPORTISTA_FLOTA: "Transportista con flota",
  EMPRESA_TRANSPORTISTA: "Publica y transporta",
  ADMIN: "Administrador",
};

const TOPE_TODAS = 100;

/** Último ingreso y último uso de una cuenta, con la fecha exacta en el tooltip. */
function UltimoIngreso({ lastLoginAt, lastActiveAt }: { lastLoginAt: Date | null; lastActiveAt: Date | null }) {
  return (
    <>
      <p
        className="text-xs"
        style={{ color: "#6B7280" }}
        title={lastLoginAt ? `Último ingreso: ${formatFechaHoraArgentina(lastLoginAt)}` : undefined}
      >
        {lastLoginAt ? `Ingresó ${formatHaceDias(lastLoginAt)}` : "Nunca ingresó"}
      </p>
      {lastActiveAt && (
        <p
          className="text-xs"
          style={{ color: "#6B7280" }}
          title={`Último uso (aprox.): ${formatFechaHoraArgentina(lastActiveAt)}`}
        >
          Usó la app {formatHaceDias(lastActiveAt)}
        </p>
      )}
    </>
  );
}

export default async function CuentasPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  // Leer la sesión además hace la página dinámica (ver admin/solicitudes).
  const session = await verifySession();
  if (session.role !== "ADMIN") {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <p className="text-gray-500">Acceso denegado</p>
      </div>
    );
  }

  const recientes = await db.user.findMany({
    where: { origenFuente: "alta_admin" },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: { id: true, name: true, email: true, telefonoLogin: true, role: true, terminosAceptadosEn: true, lastLoginAt: true, lastActiveAt: true },
  });

  const q = ((await searchParams).q ?? "").trim();
  const filtro = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" as const } },
          { email: { contains: q, mode: "insensitive" as const } },
          { phone: { contains: q } },
          { telefonoLogin: { contains: q } },
        ],
      }
    : {};
  const [todas, totalTodas] = await Promise.all([
    db.user.findMany({
      where: filtro,
      // Las que usaron la app hace menos primero; las que nunca entraron, al final.
      orderBy: [{ lastActiveAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      take: TOPE_TODAS,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        telefonoLogin: true,
        role: true,
        createdAt: true,
        lastLoginAt: true,
        lastActiveAt: true,
      },
    }),
    db.user.count({ where: filtro }),
  ]);

  const tipos = Object.entries(TIPOS_CUENTA).map(([value, t]) => ({ value, label: t.label }));
  const tarjeta = { backgroundColor: "#112424", borderColor: "#1E3838" };

  return (
    <div className="min-h-screen" style={{ backgroundColor: "#0C1E1E" }}>
      <main className="max-w-2xl mx-auto px-6 py-12 space-y-8">
        <div>
          <Link href="/admin/dashboard" className="text-sm" style={{ color: "#A8C5C5" }}>
            ← Panel
          </Link>
          <h1 className="text-2xl font-bold text-white mt-3">Crear cuenta</h1>
          <p className="text-sm mt-1" style={{ color: "#A8C5C5" }}>
            Para dar de alta clientes sin que pasen por el registro. Se crea la cuenta y se genera un link para que
            elijan su contraseña; al activarla aceptan los términos.
          </p>
        </div>

        <section className="rounded-xl border p-4" style={tarjeta}>
          <AltaCuentaForm tipos={tipos} />
        </section>

        {recientes.length > 0 && (
          <section className="space-y-2">
            <h2 className="font-semibold text-white">Creadas desde acá</h2>
            {recientes.map((u) => (
              <div
                key={u.id}
                className="rounded-xl border px-4 py-3 flex items-center justify-between gap-3"
                style={tarjeta}
              >
                <div className="min-w-0">
                  <p className="text-sm text-white truncate">
                    {u.name} <span style={{ color: "#6B7280" }}>· {ROL_LABEL[u.role] ?? u.role}</span>
                  </p>
                  <p className="text-xs truncate" style={{ color: "#6B7280" }}>
                    {[u.email, u.telefonoLogin].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="flex-shrink-0 text-right">
                  <span
                    className="text-xs font-semibold"
                    style={{ color: u.terminosAceptadosEn ? "#4ADE80" : "#F59E0B" }}
                  >
                    {u.terminosAceptadosEn ? "Activa" : "Sin activar"}
                  </span>
                  <UltimoIngreso lastLoginAt={u.lastLoginAt} lastActiveAt={u.lastActiveAt} />
                </div>
              </div>
            ))}
          </section>
        )}

        <section className="space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-semibold text-white">Todas las cuentas</h2>
            <span className="text-xs" style={{ color: "#6B7280" }}>
              {totalTodas > todas.length ? `${todas.length} de ${totalTodas}` : totalTodas}
            </span>
          </div>
          <form method="get" className="flex gap-2">
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Buscar por nombre, email o teléfono"
              className="flex-1 min-w-0 rounded-lg border px-3 py-2 text-sm text-white bg-transparent"
              style={{ borderColor: "#1E3838" }}
            />
            <button
              type="submit"
              className="rounded-lg px-4 py-2 text-sm font-semibold"
              style={{ backgroundColor: "#1E3838", color: "#A8C5C5" }}
            >
              Buscar
            </button>
          </form>
          {todas.length === 0 && (
            <p className="text-sm" style={{ color: "#6B7280" }}>
              No hay cuentas que coincidan.
            </p>
          )}
          {todas.map((u) => (
            <div
              key={u.id}
              className="rounded-xl border px-4 py-3 flex items-center justify-between gap-3"
              style={tarjeta}
            >
              <div className="min-w-0">
                <p className="text-sm text-white truncate">
                  {u.name} <span style={{ color: "#6B7280" }}>· {ROL_LABEL[u.role] ?? u.role}</span>
                </p>
                <p className="text-xs truncate" style={{ color: "#6B7280" }}>
                  {[u.email, u.telefonoLogin ?? u.phone].filter(Boolean).join(" · ")}
                </p>
                <p className="text-xs" style={{ color: "#6B7280" }}>
                  Alta {formatHaceDias(u.createdAt)}
                </p>
              </div>
              <div className="flex-shrink-0 text-right">
                <UltimoIngreso lastLoginAt={u.lastLoginAt} lastActiveAt={u.lastActiveAt} />
              </div>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
