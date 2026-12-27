import { GestionCreditos } from "./GestionCreditos";

export const metadata = { title: "Créditos y abonos" };

/**
 * Acepta ?factura=<id> (botón «Ir a cobrar» de Notificaciones: abre ese crédito, tenga o no cédula),
 * ?identificacion= o ?q= para abrir directamente una búsqueda.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PaginaCreditos({ searchParams }: { searchParams: Promise<{ identificacion?: string; q?: string; factura?: string }> }) {
  const { identificacion, q, factura } = await searchParams;
  return (
    <GestionCreditos
      busquedaInicial={(q ?? identificacion ?? "").trim().slice(0, 100)}
      facturaInicial={factura && UUID.test(factura) ? factura : null}
    />
  );
}
