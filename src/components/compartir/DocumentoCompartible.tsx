/**
 * Documento listo para entregar al cliente (factura o comprobante de abono), con sus botones:
 *  - "Enviar por WhatsApp al cliente" (verde, el primero): abre WhatsApp con el texto ya escrito.
 *  - "Compartir imagen", "Compartir PDF", "Descargar PDF" e "Imprimir".
 * El contenido (children) es lo que se convierte en imagen/PDF. Usa colores sólidos y letra Arial
 * para que la imagen se vea igual en cualquier equipo.
 */
"use client";

import { useId, useState, type ReactNode } from "react";
import { useCompartirDocumento } from "@/hooks/useCompartirDocumento";
import { enlaceConTexto } from "@/lib/whatsapp";
import { Boton } from "../ui/Boton";
import { Campo } from "../ui/Campo";
import { useAvisos } from "../ui/Avisos";

interface Props {
  /** Título al compartir (por ejemplo "Factura 000007"). */
  titulo: string;
  /** Nombre del archivo sin extensión (por ejemplo "Factura_000007_Ivan_vallejo"). */
  nombreArchivo: string;
  /**
   * Botón de WhatsApp: el texto del mensaje y el celular guardado (null si no hay).
   * Sin celular, el botón aparece desactivado y se ofrece escribir el número en el momento;
   * con `guardarTelefono`, ese número se puede guardar en la factura si la persona lo marca.
   * Si no se pasa, no se muestra el botón (por ejemplo, un abono anulado).
   */
  whatsapp?: { texto: string; telefono: string | null; guardarTelefono?: (telefono: string) => Promise<void> };
  /** Si se pasa, reemplaza TODOS los botones (por ejemplo, una venta anulada no se comparte). */
  bloqueo?: ReactNode;
  children: ReactNode;
}

export function DocumentoCompartible({ titulo, nombreArchivo, whatsapp, bloqueo, children }: Props) {
  const avisos = useAvisos();
  const { ref, ocupado, ejecutar, imprimir } = useCompartirDocumento({ titulo, nombreArchivo });

  const sinTelefono = !!whatsapp && !whatsapp.telefono?.trim();

  function enviarWhatsApp() {
    const enlace = whatsapp ? enlaceConTexto(whatsapp.telefono, whatsapp.texto) : null;
    if (!enlace) {
      avisos.error(`El teléfono «${whatsapp?.telefono ?? ""}» no es un celular válido. No se puede abrir WhatsApp.`);
      return;
    }
    window.open(enlace, "_blank", "noopener,noreferrer");
  }

  return (
    <div>
      {bloqueo ? (
        <div className="mb-5">{bloqueo}</div>
      ) : (
        <>
          {/* Botones de acción grandes: WhatsApp primero y en verde */}
          <div className="mb-3 grid gap-3 sm:grid-cols-2">
            {whatsapp &&
              (sinTelefono ? (
                // Sin celular guardado: el botón queda desactivado y abajo se puede escribir el número
                <Boton variante="exito" icono="mensaje" disabled>
                  Agrega el teléfono del cliente para enviar por WhatsApp
                </Boton>
              ) : (
                <Boton variante="exito" icono="mensaje" onClick={enviarWhatsApp}>
                  Enviar por WhatsApp al cliente
                </Boton>
              ))}
            <Boton icono="compartir" cargando={ocupado === "imagen"} disabled={!!ocupado} onClick={() => ejecutar("imagen")}>
              Compartir imagen
            </Boton>
          </div>
          {whatsapp && sinTelefono && <WhatsAppSinTelefono texto={whatsapp.texto} guardarTelefono={whatsapp.guardarTelefono} />}
          {whatsapp && (
            <p className="mb-3 text-base text-texto-suave">
              WhatsApp no permite adjuntar la imagen automáticamente desde un enlace: el mensaje lleva el detalle en texto. Si quieres enviar la imagen, usa «Compartir imagen».
            </p>
          )}
          <div className="mb-5 grid gap-3 sm:grid-cols-3">
            <Boton icono="compartir" variante="secundario" cargando={ocupado === "pdf"} disabled={!!ocupado} onClick={() => ejecutar("pdf")}>
              Compartir PDF
            </Boton>
            <Boton icono="descargar" variante="secundario" cargando={ocupado === "pdf-descarga"} disabled={!!ocupado} onClick={() => ejecutar("pdf-descarga")}>
              Descargar PDF
            </Boton>
            <Boton icono="imprimir" variante="secundario" disabled={!!ocupado} onClick={imprimir}>
              Imprimir
            </Boton>
          </div>
        </>
      )}

      {/* ---------------- Documento (esto es lo que se convierte en imagen/PDF) ---------------- */}
      <div className="overflow-x-auto rounded-xl border-2 border-linea bg-superficie-apagada p-2 sm:p-4">
        <div
          ref={ref}
          className="documento-imprimible mx-auto w-[440px] max-w-none bg-white p-6 text-[15px] leading-snug text-black"
          style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * La factura no tiene celular: se escribe uno solo para enviar este mensaje.
 * Si se marca «Guardar este número en la factura», queda en la copia de la factura (no en Clientes).
 */
function WhatsAppSinTelefono({ texto, guardarTelefono }: { texto: string; guardarTelefono?: (telefono: string) => Promise<void> }) {
  const avisos = useAvisos();
  const idCasilla = useId();
  const [numero, setNumero] = useState("");
  const [guardar, setGuardar] = useState(false);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function enviar() {
    const enlace = enlaceConTexto(numero, texto);
    if (!enlace) {
      setError("Escribe un celular válido de 10 dígitos que empiece por 3 (por ejemplo 300 123 4567).");
      return;
    }
    setError("");
    // WhatsApp se abre primero (si se espera al servidor, el navegador puede bloquear la ventana)
    window.open(enlace, "_blank", "noopener,noreferrer");
    if (guardar && guardarTelefono) {
      setGuardando(true);
      try {
        await guardarTelefono(numero.trim());
        avisos.exito("Celular guardado en la factura.");
      } catch (e) {
        avisos.error((e as Error).message);
      } finally {
        setGuardando(false);
      }
    }
  }

  return (
    <div className="mb-3 space-y-3 rounded-xl border-2 border-linea p-3">
      <Campo
        etiqueta="Celular para enviar por WhatsApp"
        type="tel"
        inputMode="tel"
        autoComplete="off"
        value={numero}
        onChange={(e) => {
          setNumero(e.target.value);
          setError("");
        }}
        error={error}
        ayuda="Solo para enviar este mensaje."
      />
      {guardarTelefono && (
        <label htmlFor={idCasilla} className="flex min-h-12 cursor-pointer items-center gap-3 text-lg">
          <input id={idCasilla} type="checkbox" className="size-6" checked={guardar} onChange={(e) => setGuardar(e.target.checked)} />
          Guardar este número en la factura
        </label>
      )}
      <Boton variante="exito" icono="mensaje" onClick={enviar} cargando={guardando} className="w-full sm:w-auto">
        Enviar por WhatsApp
      </Boton>
    </div>
  );
}

/** Fila "etiqueta ...... valor" del documento. */
export function FilaDocumento({ etiqueta, valor, className = "" }: { etiqueta: string; valor: string; className?: string }) {
  return (
    <div className={`flex justify-between gap-3 ${className}`}>
      <span>{etiqueta}</span>
      <span className="whitespace-nowrap">{valor}</span>
    </div>
  );
}

/** Encabezado del local (nombre, dirección y teléfono), igual en la factura y en el comprobante. */
export function EncabezadoLocal({ local }: { local: { nombre: string; direccion: string | null; telefono: string | null } }) {
  return (
    <>
      <p className="text-[22px] font-bold">{local.nombre}</p>
      {local.direccion && <p>{local.direccion}</p>}
      {local.telefono && <p>Tel. {local.telefono}</p>}
    </>
  );
}

/** Nombre del cliente apto para un nombre de archivo ("Iván Pérez" → "Iván_Pérez"). */
export const nombreParaArchivo = (texto: string) => texto.replace(/[^\p{L}\p{N}]+/gu, "_");
