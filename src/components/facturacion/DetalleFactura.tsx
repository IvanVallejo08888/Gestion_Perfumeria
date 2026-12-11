/**
 * Ventana con el detalle de una factura (se carga desde la API por su id).
 * Se usa en el Historial, en Créditos, en el detalle del cliente y al registrar un abono.
 *
 * Siempre muestra datos FRESCOS: el contenido se monta de nuevo cada vez que se abre la ventana,
 * así que nunca aparece la versión anterior de la factura mientras llega la nueva (antes, al
 * reabrir la misma factura después de un abono, se veía un instante el saldo viejo y el
 * WhatsApp salía con esos datos).
 *
 * En un crédito, debajo de la factura aparecen sus abonos; «Ver comprobante» destaca ese abono
 * en la misma factura (no hay un comprobante aparte).
 */
"use client";

import { useRef, useState } from "react";
import { useConsulta } from "@/hooks/useConsulta";
import type { FacturaDetalle } from "@/tipos";
import { ListaAbonos } from "../creditos/ListaAbonos";
import { Cargando, Mensaje } from "../ui/Basicos";
import { Modal } from "../ui/Modal";
import { VistaFactura } from "./VistaFactura";

interface Props {
  facturaId: string | null;
  /** Abono que se destaca arriba de la factura (recuadro «Abono de hoy»). */
  abonoDestacadoId?: string | null;
  /** true al abrirse justo después de registrar un abono: el título lo celebra. */
  abonoRecienRegistrado?: boolean;
  onCerrar: () => void;
}

export function DetalleFactura({ facturaId, ...resto }: Props) {
  // Sin factura no hay nada montado: al abrirla otra vez, la consulta empieza desde cero
  if (!facturaId) return null;
  return <ContenidoDetalle key={`${facturaId}-${resto.abonoDestacadoId ?? ""}`} facturaId={facturaId} {...resto} />;
}

function ContenidoDetalle({ facturaId, abonoDestacadoId, abonoRecienRegistrado, onCerrar }: Props & { facturaId: string }) {
  const { datos, error } = useConsulta<{ factura: FacturaDetalle }>(`/api/facturas/${facturaId}`);
  const factura = datos?.factura ?? null;
  /** Abono destacado (el recibido por props o el que se eligió con «Ver comprobante»). */
  const [destacado, setDestacado] = useState<string | null>(abonoDestacadoId ?? null);
  const inicio = useRef<HTMLDivElement>(null);

  const titulo = !factura
    ? "Detalle de factura"
    : abonoRecienRegistrado
      ? factura.pagos?.pagadoCompletamente
        ? "¡Abono registrado! Crédito pagado"
        : "¡Abono registrado!"
      : `Factura de ${factura.clienteNombre}`;

  function verAbono(abonoId: string) {
    setDestacado(abonoId);
    // Sube al inicio de la factura para que se vea el recuadro del abono
    inicio.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <Modal abierto onCerrar={onCerrar} titulo={titulo} tamano="xl">
      <div ref={inicio}>
        {error ? (
          <Mensaje tono="peligro">{error}</Mensaje>
        ) : !factura ? (
          <Cargando />
        ) : (
          <>
            <VistaFactura factura={factura} abonoDestacadoId={destacado} />
            {factura.tipo === "CREDITO" && factura.abonos.length > 0 && (
              <section className="mt-6">
                <h3 className="mb-2 text-xl font-bold">Abonos recibidos</h3>
                <ListaAbonos abonos={factura.abonos} onVer={verAbono} />
              </section>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
