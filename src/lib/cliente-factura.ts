/**
 * Datos del cliente en la factura cuando son OPCIONALES (venta de contado y crédito).
 * Funciones puras, compartidas por el navegador y el servidor.
 *
 *  - Sin nombre, la factura sale a nombre de «Consumidor final» (se guarda así en la copia).
 *  - Las líneas vacías (cédula, celular, dirección, sector) no se muestran al cliente.
 */

/** Nombre que lleva la factura cuando no se escribió el nombre del cliente. */
export const CONSUMIDOR_FINAL = "Consumidor final";

/** Texto para el sector cuando la venta no tiene sector (reportes y estadísticas). */
export const SIN_SECTOR = "Sin sector";

/** Nombre para mostrar: el guardado o «Consumidor final». */
export function nombreCliente(nombre: string | null | undefined): string {
  return nombre?.trim() || CONSUMIDOR_FINAL;
}

/**
 * ¿El crédito queda sin forma de contactar al cliente? (sin nombre y sin celular).
 * En ese caso, antes de registrarlo se pide confirmación: después solo se encuentra por el número de factura.
 */
export function sinNombreNiTelefono(cliente: { nombre?: string | null; telefono?: string | null }): boolean {
  return !cliente.nombre?.trim() && !cliente.telefono?.trim();
}
