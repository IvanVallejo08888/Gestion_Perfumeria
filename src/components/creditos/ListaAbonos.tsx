/**
 * Lista de abonos de un crédito (pantalla Créditos y ventana de la factura). Es de uso interno,
 * no forma parte de la imagen ni del PDF.
 *  - Cada abono válido tiene «Ver comprobante»: abre la factura con ese abono destacado
 *    (una sola vista para compartir: WhatsApp, imagen, PDF e impresión).
 *  - Un abono anulado (se anuló la venta) se muestra con la insignia «Anulado» y no se comparte.
 */
"use client";

import { fechaHora, pesos } from "@/lib/formato";
import { textoMedioPago } from "@/lib/pagos";
import type { AbonoDetalle } from "@/tipos";
import { Insignia } from "../ui/Basicos";
import { Boton } from "../ui/Boton";

export function ListaAbonos({ abonos, onVer }: { abonos: AbonoDetalle[]; onVer: (abonoId: string) => void }) {
  if (abonos.length === 0) return <p className="text-lg text-texto-suave">Aún no hay abonos.</p>;
  return (
    <ul className="space-y-2">
      {abonos.map((a) => (
        <li key={a.id} className="rounded-xl bg-superficie px-4 py-3 text-lg">
          <div className="flex flex-wrap justify-between gap-2">
            <span className={a.anulado ? "line-through" : ""}>
              {fechaHora(a.creadoEn)} · {textoMedioPago(a.medioPago)}
              {a.medioPago === "MIXTO" ? ` (efectivo ${pesos(a.valorEfectivo)} + transferencia ${pesos(a.valorTransferencia)})` : ""}
              {a.nota ? ` · ${a.nota}` : ""}
            </span>
            <strong className={a.anulado ? "line-through" : ""}>{pesos(a.valor)}</strong>
          </div>
          {a.anulado ? (
            // El estado no depende solo del tachado: la insignia lo dice con texto
            <p className="mt-2">
              <Insignia tono="peligro">Anulado: no cuenta como pago</Insignia>
            </p>
          ) : (
            <Boton
              className="mt-2"
              variante="secundario"
              icono="factura"
              onClick={() => onVer(a.id)}
              aria-label={`Ver comprobante del abono de ${pesos(a.valor)} del ${fechaHora(a.creadoEn)}`}
            >
              Ver comprobante
            </Boton>
          )}
        </li>
      ))}
    </ul>
  );
}
