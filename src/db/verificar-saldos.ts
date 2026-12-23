/**
 * Verifica que el saldo GUARDADO de cada crédito coincida con lo calculado a partir de sus abonos
 * (resumenPagosCredito, la misma función que usa la aplicación).
 *
 *   npm run db:verificar-saldos              → SOLO LEE: muestra qué créditos están mal (no cambia nada)
 *   npm run db:verificar-saldos -- --corregir → corrige saldo, estado y fecha de pago en una transacción
 *
 * Revisa los créditos NO anulados (en una venta anulada todos sus abonos están anulados y el saldo ya
 * no se usa). Reglas: saldo = total − abonos válidos; si el saldo es 0 el crédito está COMPLETADA
 * (con la fecha del último abono si no tenía), si no, PENDIENTE. No toca las cuotas (son internas).
 * Se puede repetir sin riesgo.
 */
import "dotenv/config";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { numeroFactura } from "../lib/formato";
import { resumenPagosCredito } from "../lib/pagos-credito";
import * as schema from "./schema";

async function main() {
  const corregir = process.argv.includes("--corregir");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });
  const { facturas, locales } = schema;

  try {
    const creditos = await db.query.facturas.findMany({
      where: and(eq(facturas.tipo, "CREDITO"), eq(facturas.anulada, false)),
      columns: { id: true, numero: true, localId: true, clienteNombre: true, total: true, saldo: true, estado: true, completadaEn: true },
      with: {
        abonos: { columns: { id: true, valor: true, medioPago: true, valorEfectivo: true, valorTransferencia: true, creadoEn: true, anulado: true } },
      },
    });
    const nombresLocal = new Map((await db.select({ id: locales.id, nombre: locales.nombre }).from(locales)).map((l) => [l.id, l.nombre]));

    const malos = creditos
      .map((f) => {
        const pagos = resumenPagosCredito(
          { total: f.total, completadaEn: f.completadaEn?.toISOString() ?? null },
          f.abonos.map((a) => ({ ...a, creadoEn: a.creadoEn.toISOString(), recibidoPor: null })),
        );
        const estadoEsperado = pagos.pagadoCompletamente ? "COMPLETADA" : "PENDIENTE";
        return { f, pagos, estadoEsperado } as const;
      })
      .filter(({ f, pagos, estadoEsperado }) => f.saldo !== pagos.saldoPendiente || f.estado !== estadoEsperado);

    console.log(`Créditos revisados: ${creditos.length}. Con diferencias: ${malos.length}.`);
    for (const { f, pagos, estadoEsperado } of malos) {
      console.log(
        `- ${nombresLocal.get(f.localId) ?? "?"} · Factura ${numeroFactura(f.numero)} · ${f.clienteNombre} · total ${f.total}` +
          ` · abonado ${pagos.totalAbonado} · saldo guardado ${f.saldo} → correcto ${pagos.saldoPendiente}` +
          (f.estado !== estadoEsperado ? ` · estado ${f.estado} → ${estadoEsperado}` : ""),
      );
    }

    if (!corregir) {
      if (malos.length) console.log("\nNo se cambió nada. Para corregir: npm run db:verificar-saldos -- --corregir");
      return;
    }

    await db.transaction(async (tx) => {
      for (const { f, pagos, estadoEsperado } of malos) {
        await tx
          .update(facturas)
          .set({
            saldo: pagos.saldoPendiente,
            estado: estadoEsperado,
            completadaEn: estadoEsperado === "COMPLETADA" ? (f.completadaEn ?? (pagos.fechaPago ? new Date(pagos.fechaPago) : new Date())) : null,
          })
          .where(eq(facturas.id, f.id));
      }
    });
    console.log(`\nCorregidos: ${malos.length}.`);
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
