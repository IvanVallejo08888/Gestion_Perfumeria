/**
 * PATCH /api/facturas/:id/telefono — Guarda en la factura el celular escrito para enviarla por WhatsApp.
 * Cuerpo: { telefono }. Solo se guarda en la COPIA de la factura (no crea ni cambia clientes) y solo
 * si la factura no tenía celular. Solo facturas del local del vendedor.
 */
import { comoVendedor, leerCuerpo, manejador, ok } from "@/lib/api";
import { idSchema, telefonoFacturaSchema } from "@/lib/validaciones";
import { guardarTelefonoFactura } from "@/server/servicios/facturas";

export const PATCH = manejador<{ id: string }>("VENDEDOR", async ({ req, usuario, params }) => {
  const { localId } = comoVendedor(usuario);
  const id = idSchema.parse(params.id);
  const { telefono } = await leerCuerpo(req, telefonoFacturaSchema);
  await guardarTelefonoFactura(localId, id, telefono);
  return ok({ guardado: true });
});
