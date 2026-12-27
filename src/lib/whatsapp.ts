/**
 * Texto y enlace para enviar por WhatsApp una factura o el aviso de un abono.
 * Son funciones puras (sin navegador ni base de datos), por eso tienen pruebas unitarias.
 * WhatsApp no permite adjuntar imágenes desde un enlace: solo se puede llenar el texto.
 *
 * Al cliente NO se le envían las cuotas ni sus fechas (son de uso interno: cobros y avisos), ni el
 * costo adicional (ni el valor ni la palabra): va sumado dentro del precio de los productos.
 * Lo abonado y el saldo salen SIEMPRE de factura.pagos (resumenPagosCredito, calculado por
 * el servidor con los abonos válidos), nunca de «total − saldo».
 */
import { CONSUMIDOR_FINAL } from "./cliente-factura";
import { fecha, fechaHora, hoyColombia, numeroFactura, pesos } from "./formato";
import { resumenPagosCredito } from "./pagos-credito";
import { subtotalParaCliente } from "./repartoAdicional";
import { textoMedioPago } from "./pagos";
import type { FacturaDetalle, MedioPago } from "@/tipos";

/** Intl usa espacios especiales ("$ 150.000"); en un mensaje de texto deben ser normales. */
export const plano = (texto: string) => texto.replace(/[  ]/g, " ");
const dinero = (valor: number) => plano(pesos(valor));
const fechaYHora = (valor: string) => plano(fechaHora(valor));
const SEPARADOR = "———";

/**
 * Convierte un teléfono al formato que pide wa.me: solo dígitos y con el indicativo 57.
 * Devuelve null si no es un celular colombiano válido.
 */
export function numeroWhatsApp(telefono: string | null | undefined): string | null {
  const digitos = (telefono ?? "").replace(/\D/g, "");
  if (/^3\d{9}$/.test(digitos)) return `57${digitos}`;
  if (/^573\d{9}$/.test(digitos)) return digitos;
  return null;
}

/**
 * Enlace wa.me con el texto listo, o null si el teléfono no es un celular válido (o no hay teléfono).
 * Se usa también con un número escrito en el momento, cuando la factura no tiene celular.
 */
export function enlaceConTexto(telefono: string | null | undefined, texto: string): string | null {
  const numero = numeroWhatsApp(telefono);
  return numero ? `https://wa.me/${numero}?text=${encodeURIComponent(texto)}` : null;
}

/** "Pago: Efectivo" o "Pago: Mixto (efectivo $ … + transferencia $ …)". */
function lineaMedioPago(pago: { medioPago: MedioPago; valorEfectivo: number; valorTransferencia: number }): string {
  if (pago.medioPago === "MIXTO") {
    return `Pago: Mixto (efectivo ${dinero(pago.valorEfectivo)} + transferencia ${dinero(pago.valorTransferencia)})`;
  }
  return `Pago: ${textoMedioPago(pago.medioPago)}`;
}

/** "Empresa: X" si el cliente tiene empresa; si no, ninguna línea. */
function lineaEmpresa(f: { clienteEmpresa: string | null }): string[] {
  return f.clienteEmpresa ? [`Empresa: ${f.clienteEmpresa}`] : [];
}

/** "¡Hola Ana!" o, si la venta es a «Consumidor final», solo "¡Hola!". */
function saludo(f: { clienteNombre: string }): string {
  return f.clienteNombre === CONSUMIDOR_FINAL ? "¡Hola!" : `¡Hola ${f.clienteNombre}!`;
}

/* -------------------------------- Factura -------------------------------- */

export function mensajeFactura(f: FacturaDetalle): string {
  const lineas = [
    `${saludo(f)} Gracias por tu compra en ${f.local.nombre} 💜`,
    `Factura N° ${numeroFactura(f.numero)} · ${fechaYHora(f.creadoEn)}`,
    // Datos del cliente: la empresa solo si la tiene
    ...lineaEmpresa(f),
    SEPARADOR,
    ...f.items.map((i) => `• ${i.nombreProducto} x${i.cantidad} — ${dinero(i.subtotal)}`),
    SEPARADOR,
    // El costo adicional va dentro del precio de los productos: el cliente nunca lo ve (tampoco en facturas antiguas)
    `Subtotal: ${dinero(subtotalParaCliente(f))}`,
  ];

  if (f.descuento > 0) lineas.push(`Descuento: − ${dinero(f.descuento)}`);
  lineas.push(`*TOTAL: ${dinero(f.total)}*`);

  if (f.tipo === "CREDITO" && f.pagos) {
    // Crédito: lo abonado y el saldo de HOY (sin cuotas ni fechas de cobro). Se decide por el TIPO,
    // no por el estado: un crédito ya pagado sigue mostrando su información de pagos.
    const p = f.pagos;
    lineas.push("Pago: Crédito");
    if (p.totalAbonado > 0) lineas.push(`Total abonado: ${dinero(p.totalAbonado)}`);
    if (p.pagadoCompletamente) lineas.push(`✔ *Crédito pagado el ${plano(fecha(p.fechaPago ?? f.creadoEn))}*`);
    else lineas.push(`*Saldo pendiente: ${dinero(p.saldoPendiente)}*`);
  } else if (f.medioPago) {
    lineas.push(lineaMedioPago({ ...f, medioPago: f.medioPago }));
  }

  lineas.push("", `¡Gracias por tu compra! 💜 Te esperamos pronto en ${f.local.nombre}.`, `Atendido por ${f.vendedorNombre}.`);
  return lineas.join("\n");
}

/** Enlace wa.me con el mensaje de la factura, o null si el teléfono de la factura no sirve. */
export function enlaceWhatsApp(f: FacturaDetalle): string | null {
  return enlaceConTexto(f.clienteTelefono, mensajeFactura(f));
}

/* --------------------------------- Abono --------------------------------- */

/** "Abono de hoy" si el abono es del día (hora de Colombia); si se reenvía otro día, solo "Abono". */
export function etiquetaAbono(creadoEn: string, ahora: Date = new Date()): string {
  return hoyColombia(new Date(creadoEn)) === hoyColombia(ahora) ? "Abono de hoy" : "Abono";
}

/** Medio de pago de un abono: "Efectivo" o "Mixto (efectivo $ … + transferencia $ …)". */
function textoMedioAbono(a: { medioPago: MedioPago; valorEfectivo: number; valorTransferencia: number }): string {
  if (a.medioPago === "MIXTO") {
    return `Mixto (efectivo ${dinero(a.valorEfectivo)} + transferencia ${dinero(a.valorTransferencia)})`;
  }
  return textoMedioPago(a.medioPago);
}

/**
 * Mensaje después de un abono, con los valores como quedaron JUSTO DESPUÉS de ese abono.
 * Si con ese abono terminó de pagar, lo felicita. Devuelve null si el abono no existe en la
 * factura o está anulado.
 */
export function mensajeAbono(f: FacturaDetalle, abonoId: string, ahora: Date = new Date()): string | null {
  const abono = f.abonos.find((a) => a.id === abonoId);
  if (!abono || abono.anulado || f.tipo !== "CREDITO") return null;
  // Mismo cálculo que el servidor, cortado en este abono
  const p = resumenPagosCredito({ total: f.total, completadaEn: f.completadaEn }, f.abonos, abonoId);

  const lineas = [
    `${saludo(f)} Recibimos tu abono en ${f.local.nombre} 💜`,
    `Factura N° ${numeroFactura(f.numero)}`,
    ...lineaEmpresa(f),
    SEPARADOR,
    `${etiquetaAbono(abono.creadoEn, ahora)}: *${dinero(abono.valor)}* · ${fechaYHora(abono.creadoEn)} · ${textoMedioAbono(abono)}`,
  ];

  if (p.pagadoCompletamente) {
    lineas.push("", `🎉 *¡Tu crédito quedó pagado por completo!* Total pagado: ${dinero(p.totalCredito)} — ¡Gracias por tu confianza!`);
  } else {
    lineas.push(
      `Total abonado: ${dinero(p.totalAbonado)} de ${dinero(p.totalCredito)}`,
      `*Saldo faltante: ${dinero(p.saldoPendiente)}*`,
      "",
      "¡Gracias por tu abono! 🙌",
    );
  }

  lineas.push(`Atendido por ${abono.recibidoPor ?? f.vendedorNombre}.`);
  return lineas.join("\n");
}

/** Enlace wa.me con el mensaje del abono, o null si el teléfono no sirve o el abono está anulado. */
export function enlaceWhatsAppAbono(f: FacturaDetalle, abonoId: string, ahora: Date = new Date()): string | null {
  const texto = mensajeAbono(f, abonoId, ahora);
  return texto ? enlaceConTexto(f.clienteTelefono, texto) : null;
}
