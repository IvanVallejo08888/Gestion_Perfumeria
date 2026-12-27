/**
 * Factura lista para compartir (WhatsApp, imagen, PDF e impresión: ver DocumentoCompartible).
 *
 * En un crédito (se decide por el TIPO, nunca por el estado: un crédito ya pagado sigue mostrando
 * sus pagos) debajo del total va: forma de pago, los abonos realizados, el total abonado y el
 * saldo pendiente; si ya está pagado, el recuadro verde «CRÉDITO PAGADO POR COMPLETO».
 * Todo sale de factura.pagos (resumenPagosCredito, calculado por el servidor con los abonos).
 * Al cliente NO se le muestran las cuotas ni sus fechas (son de uso interno), ni el costo adicional:
 * va sumado dentro del precio de cada producto (repartirAdicional).
 *
 * Con `abonoDestacadoId` (al registrar un abono o al volver a ver uno) la factura lleva arriba
 * el recuadro «Abono de hoy» con los valores de ese momento, y el WhatsApp es el del abono.
 */
"use client";

import { useState } from "react";
import { describirClasificacion, ETIQUETA_TIPO } from "@/lib/clasificacion";
import { nombreCliente } from "@/lib/cliente-factura";
import { fecha, fechaHora, numeroFactura, pesos } from "@/lib/formato";
import { abonosParaFactura, resumenPagosCredito } from "@/lib/pagos-credito";
import { subtotalParaCliente } from "@/lib/repartoAdicional";
import { textoMedioPago } from "@/lib/pagos";
import { api } from "@/lib/http";
import { etiquetaAbono, mensajeAbono, mensajeFactura } from "@/lib/whatsapp";
import type { FacturaDetalle } from "@/tipos";
import { DocumentoCompartible, EncabezadoLocal, FilaDocumento as Fila, nombreParaArchivo } from "../compartir/DocumentoCompartible";
import { Mensaje } from "../ui/Basicos";

export function VistaFactura({ factura: original, abonoDestacadoId }: { factura: FacturaDetalle; abonoDestacadoId?: string | null }) {
  // Celular escrito al enviar por WhatsApp y guardado en la factura (la factura no tenía): se muestra al instante
  const [telefonoGuardado, setTelefonoGuardado] = useState<string | null>(null);
  const factura = original.clienteTelefono || !telefonoGuardado ? original : { ...original, clienteTelefono: telefonoGuardado };
  const esCredito = factura.tipo === "CREDITO";
  const pagos = esCredito ? factura.pagos : null;

  // Abono destacado (válido y de esta factura) y cómo quedó el crédito justo después de él
  const abono = esCredito && abonoDestacadoId ? factura.abonos.find((a) => a.id === abonoDestacadoId && !a.anulado) : undefined;
  const trasAbono = abono ? resumenPagosCredito({ total: factura.total, completadaEn: factura.completadaEn }, factura.abonos, abono.id) : null;
  const { visibles, anteriores } = abonosParaFactura(pagos?.abonos ?? []);

  // Mensaje final según el caso
  const despedida = trasAbono
    ? trasAbono.pagadoCompletamente
      ? "🎉 ¡Gracias por completar tu crédito!"
      : "¡Gracias por tu abono!"
    : pagos?.pagadoCompletamente
      ? "🎉 ¡Gracias por completar tu crédito!"
      : "¡Gracias por su compra!";

  /* Venta anulada: se puede ver, pero no compartir (el cliente no debe recibir una factura que ya no vale) */
  const bloqueo = factura.anulada ? (
    <Mensaje tono="peligro" titulo="Venta eliminada (anulada)">
      <p>Motivo: {factura.motivoAnulacion}</p>
      <p>
        Eliminada por {factura.anuladaPorNombre ?? "—"}
        {factura.anuladaEn ? ` el ${fechaHora(factura.anuladaEn)}` : ""}.
      </p>
      <p>Esta factura no se puede enviar ni compartir.</p>
    </Mensaje>
  ) : undefined;

  return (
    <DocumentoCompartible
      titulo={`Factura ${numeroFactura(factura.numero)}${abono ? " · Abono" : ""}`}
      nombreArchivo={`Factura_${numeroFactura(factura.numero)}${abono ? "_Abono" : ""}_${nombreParaArchivo(factura.clienteNombre)}`}
      whatsapp={{
        texto: (abono ? mensajeAbono(factura, abono.id) : null) ?? mensajeFactura(factura),
        telefono: factura.clienteTelefono,
        guardarTelefono: async (telefono) => {
          await api(`/api/facturas/${factura.id}/telefono`, { method: "PATCH", json: { telefono } });
          setTelefonoGuardado(telefono);
        },
      }}
      bloqueo={bloqueo}
    >
      <div className="text-center">
        <EncabezadoLocal local={factura.local} />
        <p className={`mt-3 inline-block rounded px-3 py-1 text-[16px] font-bold text-white ${esCredito ? "bg-[#92400e]" : "bg-[#4b0081]"}`}>
          {esCredito ? "FACTURA DE CRÉDITO" : "FACTURA DE VENTA"} N° {numeroFactura(factura.numero)}
        </p>
        <p className="mt-1">{fechaHora(factura.creadoEn)}</p>
      </div>

      {/* Recuadro del abono recién registrado (o del abono que se está volviendo a ver) */}
      {abono && trasAbono && (
        <div className="mt-3 rounded border-[3px] border-[#4b0081] bg-[#f3e8ff] px-3 py-2">
          <p className="text-[17px] font-bold">
            {etiquetaAbono(abono.creadoEn)}: {pesos(abono.valor)}
          </p>
          <p className="text-[14px]">
            {fechaHora(abono.creadoEn)} — {textoMedioPago(abono.medioPago)}
            {abono.medioPago === "MIXTO" && ` (efectivo ${pesos(abono.valorEfectivo)} + transferencia ${pesos(abono.valorTransferencia)})`}
          </p>
          <p className="mt-1">
            Total abonado: <b>{pesos(trasAbono.totalAbonado)}</b> de {pesos(trasAbono.totalCredito)}
          </p>
          {trasAbono.pagadoCompletamente ? (
            <p className="mt-1 rounded bg-[#166534] px-2 py-1 text-center font-bold text-white">✔ ¡CRÉDITO PAGADO POR COMPLETO!</p>
          ) : (
            <p className="text-[18px] font-bold">Saldo faltante: {pesos(trasAbono.saldoPendiente)}</p>
          )}
        </div>
      )}

      <div className="mt-4 border-y border-dashed border-black py-3">
        {/* Los datos del cliente son opcionales: sin nombre sale «Consumidor final» y las líneas vacías no se muestran */}
        <p className="break-words"><b>Cliente:</b> {nombreCliente(factura.clienteNombre)}</p>
        {/* Solo si el cliente tenía empresa el día de la venta (las facturas antiguas no la tienen) */}
        {factura.clienteEmpresa && <p className="break-words"><b>Empresa:</b> {factura.clienteEmpresa}</p>}
        {factura.clienteIdentificacion && <p><b>Identificación:</b> {factura.clienteIdentificacion}</p>}
        {factura.clienteTelefono && <p><b>Teléfono:</b> {factura.clienteTelefono}</p>}
        {factura.clienteDireccion && <p className="break-words"><b>Dirección:</b> {factura.clienteDireccion}</p>}
        {factura.clienteSector && <p><b>Sector:</b> {factura.clienteSector}</p>}
      </div>

      <table className="mt-3 w-full">
        <thead>
          <tr className="border-b border-black text-left">
            <th className="py-1">Producto</th>
            <th className="py-1 text-center">Cant.</th>
            <th className="py-1 text-right">Valor</th>
          </tr>
        </thead>
        <tbody>
          {factura.items.map((i) => (
            <tr key={i.id} className="align-top">
              <td className="py-1 pr-2 break-words">
                {i.nombreProducto}
                {/*
                 * Ventas nuevas: el nombre ya trae marca, concentración, ml y género ("· ");
                 * solo se agrega el tipo (Original, 1.1…). Facturas antiguas: la clasificación como antes.
                 */}
                {i.nombreProducto.includes(" · ") ? (
                  i.tipo && (
                    <>
                      <br />
                      <span className="text-[15px]">{ETIQUETA_TIPO[i.tipo]}</span>
                    </>
                  )
                ) : (
                  <>
                    <br />
                    <span className="text-[15px]">{describirClasificacion(i)}</span>
                  </>
                )}
                <br />
                <span className="text-[15px]">{pesos(i.precioUnitario)} c/u</span>
              </td>
              <td className="py-1 text-center">{i.cantidad}</td>
              <td className="py-1 text-right whitespace-nowrap">{pesos(i.subtotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-2 space-y-0.5 border-t border-dashed border-black pt-2">
        {/* El costo adicional NUNCA se muestra al cliente: va dentro del precio de los productos (y en las
            facturas antiguas, dentro del subtotal). Ver subtotalParaCliente. */}
        <Fila etiqueta="Subtotal" valor={pesos(subtotalParaCliente(factura))} />
        {factura.descuento > 0 && <Fila etiqueta="Descuento" valor={`− ${pesos(factura.descuento)}`} />}
        <div className="flex justify-between pt-1 text-[20px] font-bold">
          <span>TOTAL</span>
          <span>{pesos(factura.total)}</span>
        </div>
        {factura.medioPago && <Fila etiqueta="Medio de pago" valor={textoMedioPago(factura.medioPago)} />}
        {factura.medioPago === "MIXTO" && (
          <>
            <Fila etiqueta="Efectivo" valor={pesos(factura.valorEfectivo)} />
            <Fila etiqueta="Transferencia" valor={pesos(factura.valorTransferencia)} />
          </>
        )}
      </div>

      {/* Crédito: forma de pago, abonos, total abonado y saldo de HOY (sin cuotas ni fechas de cobro) */}
      {esCredito && pagos && (
        <div className="mt-3 space-y-0.5 border-t border-dashed border-black pt-2">
          <Fila etiqueta="Forma de pago" valor="Crédito" />
          {factura.anulada ? (
            <p className="mt-1 font-bold">Venta anulada: sus abonos también se anularon.</p>
          ) : (
            <>
              {visibles.length > 0 && (
                <div className="mt-1">
                  <p className="font-bold">Abonos realizados</p>
                  {anteriores > 0 && (
                    <p className="text-[14px]">
                      … y {anteriores} {anteriores === 1 ? "abono anterior" : "abonos anteriores"}
                    </p>
                  )}
                  {visibles.map((a) => (
                    <Fila
                      key={a.id}
                      className="text-[14px]"
                      etiqueta={`${fecha(a.creadoEn)} · ${textoMedioPago(a.medioPago)}`}
                      valor={pesos(a.valor)}
                    />
                  ))}
                </div>
              )}
              <Fila className="mt-1 font-bold" etiqueta="Total abonado" valor={pesos(pagos.totalAbonado)} />
              <div className="mt-1 flex justify-between rounded bg-[#fef3c7] px-2 py-1.5 text-[19px] font-bold">
                <span>Saldo pendiente</span>
                <span>{pesos(pagos.saldoPendiente)}</span>
              </div>
              {pagos.pagadoCompletamente && (
                <p className="mt-2 rounded bg-[#166534] px-2 py-1.5 text-center font-bold text-white">
                  ✔ CRÉDITO PAGADO POR COMPLETO{pagos.fechaPago ? ` el ${fecha(pagos.fechaPago)}` : ""}
                </p>
              )}
            </>
          )}
        </div>
      )}

      {factura.notas && <p className="mt-3 text-[15px]"><b>Notas:</b> {factura.notas}</p>}
      <p className="mt-4 text-center text-[15px]">Atendido por: {factura.vendedorNombre}</p>
      <p className="mt-1 text-center font-bold">{despedida}</p>
    </DocumentoCompartible>
  );
}
