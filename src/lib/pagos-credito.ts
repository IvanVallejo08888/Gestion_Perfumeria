/**
 * Resumen de pagos de un crédito: la ÚNICA fuente de verdad de lo abonado y del saldo.
 *
 * Todo lo que muestra pagos de un crédito (factura en pantalla, imagen, PDF, impresión, WhatsApp,
 * pantalla Créditos y Excel) usa este resumen, que calcula el SERVIDOR a partir de los abonos
 * guardados (obtenerFactura, listarCreditos, reportes). Nunca se calcula con «total − saldo».
 *
 * Reglas:
 *  - Los abonos anulados NO cuentan (se anulan al eliminar la venta).
 *  - saldoPendiente = total − abonado, nunca negativo.
 *  - El crédito está pagado cuando el saldo llega a 0. La fecha de pago es la que se guardó al
 *    completarse (completadaEn); si falta, la del último abono.
 *  - Con `hastaAbonoId` el resumen se calcula como quedó JUSTO DESPUÉS de ese abono
 *    (para el recuadro «Abono de hoy» o al volver a ver un abono antiguo).
 *
 * Es una función pura (sin base de datos ni navegador): por eso tiene pruebas unitarias.
 */
import type { MedioPago } from "@/tipos";

/** Un abono tal como lo necesita el resumen. */
export interface AbonoPago {
  id: string;
  valor: number;
  medioPago: MedioPago;
  valorEfectivo: number;
  valorTransferencia: number;
  /** Fecha y hora ISO del abono. */
  creadoEn: string;
  anulado: boolean;
  /** Nombre de quien recibió el abono (null si ese usuario ya no existe). */
  recibidoPor: string | null;
}

/** Abono válido dentro del resumen (sin la marca de anulado: los anulados no entran). */
export type AbonoResumen = Omit<AbonoPago, "anulado">;

export interface ResumenPagosCredito {
  totalCredito: number;
  /** Suma de los abonos NO anulados. */
  totalAbonado: number;
  /** total − abonado, nunca negativo. */
  saldoPendiente: number;
  cantidadAbonos: number;
  ultimoAbono: AbonoResumen | null;
  /** Abonos válidos, del más antiguo al más reciente. */
  abonos: AbonoResumen[];
  pagadoCompletamente: boolean;
  /** Fecha ISO en que se completó el pago (null si aún debe). */
  fechaPago: string | null;
}

/** Orden estable: por fecha y, si dos abonos tienen la misma hora, por id. */
function porFecha(a: AbonoPago, b: AbonoPago) {
  const diferencia = new Date(a.creadoEn).getTime() - new Date(b.creadoEn).getTime();
  return diferencia !== 0 ? diferencia : a.id.localeCompare(b.id);
}

export function resumenPagosCredito(
  credito: { total: number; completadaEn: string | null },
  abonos: AbonoPago[],
  hastaAbonoId?: string,
): ResumenPagosCredito {
  let validos = abonos.filter((a) => !a.anulado).sort(porFecha);

  // «Como quedó después de ese abono»: se ignoran los abonos posteriores
  if (hastaAbonoId) {
    const posicion = validos.findIndex((a) => a.id === hastaAbonoId);
    if (posicion >= 0) validos = validos.slice(0, posicion + 1);
  }

  const lista: AbonoResumen[] = validos.map(({ anulado: _anulado, ...a }) => a);
  const totalAbonado = lista.reduce((suma, a) => suma + a.valor, 0);
  const saldoPendiente = Math.max(0, credito.total - totalAbonado);
  const ultimoAbono = lista.at(-1) ?? null;
  const pagadoCompletamente = saldoPendiente === 0;

  // Para un resumen «hasta un abono» la fecha de pago es la de ese abono (completadaEn es la de hoy)
  const fechaPago = !pagadoCompletamente ? null : hastaAbonoId ? (ultimoAbono?.creadoEn ?? null) : (credito.completadaEn ?? ultimoAbono?.creadoEn ?? null);

  return {
    totalCredito: credito.total,
    totalAbonado,
    saldoPendiente,
    cantidadAbonos: lista.length,
    ultimoAbono,
    abonos: lista,
    pagadoCompletamente,
    fechaPago,
  };
}

/** Máximo de abonos que caben en la factura de 440px antes de resumir los más antiguos. */
export const MAX_ABONOS_EN_FACTURA = 6;

/**
 * Abonos que se listan en la factura: todos si son 6 o menos; si son más, los 5 últimos
 * y cuántos anteriores quedaron por fuera («… y N abonos anteriores»).
 */
export function abonosParaFactura(abonos: AbonoResumen[]): { visibles: AbonoResumen[]; anteriores: number } {
  if (abonos.length <= MAX_ABONOS_EN_FACTURA) return { visibles: abonos, anteriores: 0 };
  const visibles = abonos.slice(-(MAX_ABONOS_EN_FACTURA - 1));
  return { visibles, anteriores: abonos.length - visibles.length };
}
