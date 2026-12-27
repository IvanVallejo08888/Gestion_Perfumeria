/**
 * Servicio de créditos: búsqueda (cédula, celular, nombre o número de factura), abonos y fechas de cuotas.
 * Los créditos sin cliente registrado («Consumidor final») se listan y se abonan igual que los demás.
 *
 * Al abonar:
 *  - El valor se aplica a las cuotas en orden (primero la más antigua).
 *  - El saldo se RECALCULA con la suma de los abonos válidos (no anulados), no se resta del
 *    saldo guardado: así un saldo desfasado se corrige solo en el siguiente abono.
 *  - Cuando el saldo llega a 0, el crédito pasa de PENDIENTE a COMPLETADA
 *    y aparece en el historial de ventas completadas.
 *  - Se devuelve el id del abono: el navegador pide de nuevo la factura actualizada y la
 *    muestra con el recuadro «Abono de hoy» (una sola pantalla para compartir).
 *
 * Las ventas anuladas ("Eliminar venta") no aparecen aquí y no admiten abonos ni cambios de fecha.
 */
import "server-only";
import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { abonos, clientes, cuotas, facturas } from "@/db/schema";
import { ApiError, type VendedorSesion } from "@/lib/api";
import { escaparLike, normalizarTelefono, normalizarTexto } from "@/lib/formato";
import { resumenPagosCredito, type ResumenPagosCredito } from "@/lib/pagos-credito";
import { resolverPago, type DatosPago } from "./pagos";

/**
 * Condición de búsqueda del cliente: coincidencia parcial, sin distinguir mayúsculas ni tildes.
 *  - Identificación o celular: se comparan solo los dígitos ("300 123" encuentra "3001234567").
 *  - Nombre: cada palabra debe aparecer, en cualquier orden ("perez maria" encuentra "María Pérez").
 * Se busca en la copia guardada en la factura Y en los datos ACTUALES del cliente (por clienteId):
 * así sus créditos se siguen encontrando aunque la cédula, el nombre o el teléfono se corrijan
 * después de la venta (la factura conserva los datos del día de la venta).
 */
function condicionBusquedaCliente(localId: string, texto: string): SQL | undefined {
  const opciones: SQL[] = [ilike(facturas.clienteNombre, `%${escaparLike(texto)}%`)];
  const delCliente: SQL[] = [];
  const digitos = texto.replace(/\D/g, "");
  // Número de factura: «45», «000045» o «N° 45» (así se encuentran también los créditos sin cédula ni nombre)
  if (digitos && digitos.length <= 9 && /^[\sN°º#.:-]*\d+$/iu.test(texto.trim())) opciones.push(eq(facturas.numero, Number(digitos)));
  if (digitos) {
    const parecido = `%${digitos}%`;
    opciones.push(ilike(facturas.clienteIdentificacion, parecido));
    opciones.push(sql`regexp_replace(${facturas.clienteTelefono}, '\\D', '', 'g') like ${parecido}`);
    delCliente.push(ilike(clientes.identificacion, parecido), ilike(clientes.telefonoDigitos, `%${normalizarTelefono(texto)}%`));
  }
  const palabras = normalizarTexto(texto).split(" ").filter(Boolean);
  if (palabras.length) {
    opciones.push(and(...palabras.map((p) => ilike(facturas.clienteNombreBusqueda, `%${escaparLike(p)}%`)))!);
    delCliente.push(and(...palabras.map((p) => ilike(clientes.nombreBusqueda, `%${escaparLike(p)}%`)))!);
  }
  if (delCliente.length) {
    opciones.push(
      inArray(
        facturas.clienteId,
        db.select({ id: clientes.id }).from(clientes).where(and(eq(clientes.localId, localId), or(...delCliente))),
      ),
    );
  }
  return or(...opciones);
}

export async function listarCreditos(localId: string, busqueda?: string, facturaId?: string) {
  const condiciones = [eq(facturas.localId, localId), eq(facturas.tipo, "CREDITO"), eq(facturas.anulada, false)];
  // Con facturaId (botón «Ir a cobrar» de Notificaciones): solo ese crédito, tenga o no cliente registrado.
  // Sin búsqueda: solo los créditos pendientes. Con búsqueda: todos los créditos de los clientes que coinciden.
  const texto = busqueda?.trim();
  const condicionCliente = texto ? condicionBusquedaCliente(localId, texto) : undefined;
  if (facturaId) condiciones.push(eq(facturas.id, facturaId));
  else if (condicionCliente) condiciones.push(condicionCliente);
  else condiciones.push(eq(facturas.estado, "PENDIENTE"));

  const lista = await db.query.facturas.findMany({
    where: and(...condiciones),
    columns: {
      id: true,
      numero: true,
      estado: true,
      clienteNombre: true,
      clienteIdentificacion: true,
      clienteTelefono: true,
      clienteEmpresa: true,
      total: true,
      saldo: true,
      creadoEn: true,
      completadaEn: true,
    },
    with: {
      cuotas: { orderBy: asc(cuotas.numero), columns: { fechaVencimiento: true, estado: true } },
      abonos: { columns: { id: true, valor: true, medioPago: true, valorEfectivo: true, valorTransferencia: true, creadoEn: true, anulado: true } },
    },
    orderBy: [asc(facturas.estado), desc(facturas.creadoEn)],
    limit: 200,
  });

  return lista.map(({ cuotas: listaCuotas, abonos: listaAbonos, ...f }) => {
    const proxima = listaCuotas.find((c) => c.estado === "PENDIENTE");
    const completadaEn = f.completadaEn?.toISOString() ?? null;
    // Lo abonado y el saldo salen de la misma función que usa la factura
    const pagos = resumenPagosCredito(
      { total: f.total, completadaEn },
      listaAbonos.map((a) => ({ ...a, creadoEn: a.creadoEn.toISOString(), recibidoPor: null })),
    );
    return {
      ...f,
      saldo: pagos.saldoPendiente,
      totalAbonado: pagos.totalAbonado,
      cantidadAbonos: pagos.cantidadAbonos,
      creadoEn: f.creadoEn.toISOString(),
      completadaEn,
      totalCuotas: listaCuotas.length,
      cuotasPagadas: listaCuotas.filter((c) => c.estado === "PAGADA").length,
      proximaCuota: proxima?.fechaVencimiento.toISOString() ?? null,
    };
  });
}

export type CreditoResumen = Awaited<ReturnType<typeof listarCreditos>>[number];

/**
 * Resumen de pagos de varios créditos a la vez (para el Excel y los reportes), con la misma
 * función que usa la factura. Recibe total y completadaEn de cada crédito y consulta sus abonos.
 */
export async function resumenesPagosCredito(
  creditos: { id: string; total: number; completadaEn: Date | null }[],
): Promise<Map<string, ResumenPagosCredito>> {
  const resultado = new Map<string, ResumenPagosCredito>();
  if (creditos.length === 0) return resultado;
  const filas = await db
    .select({
      id: abonos.id,
      facturaId: abonos.facturaId,
      valor: abonos.valor,
      medioPago: abonos.medioPago,
      valorEfectivo: abonos.valorEfectivo,
      valorTransferencia: abonos.valorTransferencia,
      creadoEn: abonos.creadoEn,
      anulado: abonos.anulado,
    })
    .from(abonos)
    .where(inArray(abonos.facturaId, creditos.map((c) => c.id)));
  const porFactura = new Map<string, typeof filas>();
  for (const a of filas) porFactura.set(a.facturaId, [...(porFactura.get(a.facturaId) ?? []), a]);
  for (const c of creditos) {
    const lista = (porFactura.get(c.id) ?? []).map(({ facturaId: _f, ...a }) => ({ ...a, creadoEn: a.creadoEn.toISOString(), recibidoPor: null }));
    resultado.set(c.id, resumenPagosCredito({ total: c.total, completadaEn: c.completadaEn?.toISOString() ?? null }, lista));
  }
  return resultado;
}

export async function registrarAbono(vendedor: VendedorSesion, facturaId: string, valor: number, pago: DatosPago, nota?: string) {
  // El medio de pago se valida sobre el valor del abono, con la misma lógica de la factura
  const reparto = resolverPago(pago, valor);

  const abonoId = await db.transaction(async (tx) => {
    // Bloquea la fila de la factura para evitar dos abonos simultáneos sobre el mismo saldo
    const [factura] = await tx
      .select()
      .from(facturas)
      .where(and(eq(facturas.id, facturaId), eq(facturas.localId, vendedor.localId)))
      .for("update");

    if (!factura || factura.tipo !== "CREDITO") throw new ApiError(404, "El crédito no existe.");
    // La anulación también bloquea esta fila: si llega primero, el abono se rechaza aquí
    if (factura.anulada) throw new ApiError(400, "Esta venta fue eliminada: no se pueden registrar abonos.");
    if (factura.estado === "COMPLETADA") throw new ApiError(400, "Este crédito ya está pagado en su totalidad.");

    // Saldo real = total − abonos válidos (la fila está bloqueada: nadie más abona mientras tanto)
    const [{ abonado }] = await tx
      .select({ abonado: sql<number>`coalesce(sum(${abonos.valor}), 0)::int` })
      .from(abonos)
      .where(and(eq(abonos.facturaId, facturaId), eq(abonos.anulado, false)));
    const saldoActual = Math.max(0, factura.total - Number(abonado));
    if (valor > saldoActual) {
      throw new ApiError(400, `El abono no puede ser mayor que el saldo pendiente (${saldoActual.toLocaleString("es-CO")}).`);
    }

    const [nuevo] = await tx
      .insert(abonos)
      .values({ facturaId, usuarioId: vendedor.id, valor, ...reparto, nota: nota || null })
      .returning({ id: abonos.id });

    // Aplicar el abono a las cuotas pendientes, en orden
    const pendientes = await tx
      .select()
      .from(cuotas)
      .where(and(eq(cuotas.facturaId, facturaId), eq(cuotas.estado, "PENDIENTE")))
      .orderBy(asc(cuotas.numero));

    let restante = valor;
    const ahora = new Date();
    for (const cuota of pendientes) {
      if (restante <= 0) break;
      const falta = cuota.valor - cuota.valorPagado;
      const aplicado = Math.min(falta, restante);
      restante -= aplicado;
      const pagada = cuota.valorPagado + aplicado >= cuota.valor;
      await tx
        .update(cuotas)
        .set({ valorPagado: cuota.valorPagado + aplicado, estado: pagada ? "PAGADA" : "PENDIENTE", pagadaEn: pagada ? ahora : null })
        .where(eq(cuotas.id, cuota.id));
    }

    const nuevoSaldo = saldoActual - valor;
    await tx
      .update(facturas)
      .set({
        saldo: nuevoSaldo,
        estado: nuevoSaldo === 0 ? "COMPLETADA" : "PENDIENTE",
        completadaEn: nuevoSaldo === 0 ? ahora : null,
      })
      .where(eq(facturas.id, facturaId));

    return nuevo.id;
  });

  // Solo el id: la pantalla vuelve a pedir la factura al servidor (nunca muestra datos viejos)
  return { abonoId };
}

/** Cambia la fecha y hora de cobro de una cuota que aún no se ha pagado. */
export async function cambiarFechaCuota(localId: string, cuotaId: string, fechaVencimiento: Date) {
  const cuota = await db.query.cuotas.findFirst({
    where: eq(cuotas.id, cuotaId),
    with: { factura: { columns: { localId: true, anulada: true } } },
  });
  if (!cuota || cuota.factura.localId !== localId) throw new ApiError(404, "La cuota no existe.");
  if (cuota.factura.anulada) throw new ApiError(400, "Esta venta fue eliminada: ya no se pueden cambiar sus fechas de cobro.");
  if (cuota.estado === "PAGADA") throw new ApiError(400, "No se puede cambiar la fecha de una cuota ya pagada.");
  await db.update(cuotas).set({ fechaVencimiento }).where(eq(cuotas.id, cuotaId));
}
