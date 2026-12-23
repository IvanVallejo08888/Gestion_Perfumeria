/**
 * POST /api/creditos/:id/abonos — Registrar un abono. Si el saldo llega a 0, el crédito queda COMPLETADO.
 * Devuelve { abonoId }: la pantalla pide de nuevo GET /api/facturas/:id para mostrar la factura actualizada.
 */
import { comoVendedor, leerCuerpo, manejador, ok } from "@/lib/api";
import { abonoSchema } from "@/lib/validaciones";
import { registrarAbono } from "@/server/servicios/creditos";

export const POST = manejador<{ id: string }>("VENDEDOR", async ({ req, usuario, params }) => {
  const vendedor = comoVendedor(usuario);
  const { valor, nota, ...pago } = await leerCuerpo(req, abonoSchema);
  return ok(await registrarAbono(vendedor, params.id, valor, pago, nota), 201);
});
