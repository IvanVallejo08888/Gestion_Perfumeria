/**
 * Editor de cuotas: lo usan el crédito de la factura (cobros a clientes) y el gasto a crédito (pagos de deudas).
 * 1. La persona escribe cuántas cuotas son (un número entero positivo).
 * 2. Elige solo el DÍA de cada cuota. Las cuotas nuevas arrancan un mes después de la anterior y cada una
 *    se puede cambiar a gusto. La hora no se pregunta: la fecha se guarda a las 10:00 a. m. (ver HORA_COBRO).
 * 3. El VALOR de cada cuota lo escribe la persona. Si activa "Distribuir automáticamente"
 *    (apagado de entrada), escribe solo la cuota 1 y lo que queda del total se reparte
 *    en partes iguales entre las cuotas 2 en adelante.
 * 4. Un resumen muestra cuánto se ha asignado y cuánto falta o sobra: las cuotas deben sumar el total.
 * Estas fechas se usan después como recordatorios en "Notificaciones".
 *
 * Opciones (las usa el gasto a crédito; la factura usa los valores por defecto):
 *  - avisarVencidas: muestra «Esta cuota ya está vencida» si el día ya pasó (deudas antiguas).
 */
"use client";

import { useEffect, useId, useState } from "react";
import {
  ajustarCantidadValores,
  ajustarFechasCuotas,
  conHoraDeCobro,
  diaYaPaso,
  leerNumeroCuotas,
  MAXIMO_CUOTAS,
  repartirDespuesDeLaPrimera,
  resumirCuotas,
  soloDia,
} from "@/lib/cuotas";
import { fechaLarga, pesos } from "@/lib/formato";
import { Campo, CampoDinero } from "../ui/Campo";
import { Icono } from "../ui/Icono";

export interface ConfigCuotas {
  cantidad: number;
  /** Fecha de cada cuota ("AAAA-MM-DDT10:00"): la persona elige solo el día (editable) */
  fechas: string[];
  /** "Distribuir automáticamente": la cuota 1 es manual y el resto del total se reparte entre las demás */
  automatico: boolean;
}

/** Configuración inicial: 3 cuotas, la primera dentro de un mes (a las 10:00 a. m.), en modo manual. */
export function configInicial(): ConfigCuotas {
  return { cantidad: 3, fechas: ajustarFechasCuotas([], 3), automatico: false };
}

interface Props {
  config: ConfigCuotas;
  onCambio: (c: ConfigCuotas) => void;
  total: number;
  /** Valor de cada cuota (0 = sin escribir). Deben sumar el total. */
  valores: number[];
  onValores: (valores: number[]) => void;
  error?: string;
  /** Título del grupo (por defecto, el de la factura). */
  titulo?: string;
  /** "cobro" (cuotas de un cliente) o "pago" (cuotas de una deuda). */
  accion?: "cobro" | "pago";
  avisarVencidas?: boolean;
}

export function EditorCuotas({
  config,
  onCambio,
  total,
  valores,
  onValores,
  error,
  titulo = "3. Cuotas del crédito",
  accion = "cobro",
  avisarVencidas = false,
}: Props) {
  const tituloId = useId();
  const ayudaSwitchId = useId();
  // Lo que se ve escrito en «Número de cuotas» (puede estar vacío o a medias mientras la persona escribe)
  const [textoCantidad, setTextoCantidad] = useState(String(config.cantidad));
  const errorCantidad = leerNumeroCuotas(textoCantidad) === null ? `Escribe un número entero de 1 a ${MAXIMO_CUOTAS}.` : undefined;
  const { asignado, diferencia } = resumirCuotas(valores, total);
  const cuadra = total > 0 && diferencia === 0 && valores.length === config.cantidad && valores.every((v) => v > 0);
  const progreso = total > 0 ? Math.min(100, Math.round((asignado / total) * 100)) : 0;
  // Con una sola cuota no hay "cuotas después de la primera": el modo automático no aplica
  const hayVarias = config.cantidad > 1;
  const auto = config.automatico && hayVarias;
  const primera = valores[0] ?? 0;

  // En modo automático las cuotas 2..N siguen a la cuota 1 y al total (si cambian los productos, el descuento o el valor)
  useEffect(() => {
    if (!auto) return;
    const repartidos = repartirDespuesDeLaPrimera(total, valores[0] ?? 0, config.cantidad);
    if (repartidos.length !== valores.length || repartidos.some((v, i) => v !== valores[i])) onValores(repartidos);
  }, [auto, valores, total, config.cantidad, onValores]);

  // Si la cantidad cambia desde afuera (borrador recuperado, «Limpiar todo»), el campo la muestra
  useEffect(() => {
    setTextoCantidad((t) => (leerNumeroCuotas(t) === config.cantidad ? t : String(config.cantidad)));
  }, [config.cantidad]);

  /** Solo se aplica un entero de 1 a 60; mientras el texto no sea válido, las cuotas quedan como están. */
  const cambiarCantidad = (texto: string) => {
    setTextoCantidad(texto);
    const cantidad = leerNumeroCuotas(texto);
    if (cantidad === null || cantidad === config.cantidad) return;
    onCambio({ ...config, cantidad, fechas: ajustarFechasCuotas(config.fechas, cantidad) });
    // Se conservan los valores escritos (las cuotas nuevas quedan vacías o se reparten)
    const ajustados = ajustarCantidadValores(valores, cantidad);
    onValores(config.automatico && cantidad > 1 ? repartirDespuesDeLaPrimera(total, ajustados[0] ?? 0, cantidad) : ajustados);
  };

  const cambiarAutomatico = () => {
    const automatico = !config.automatico;
    onCambio({ ...config, automatico });
    // Al apagarlo, los valores repartidos se quedan para que la persona los ajuste a mano
    if (automatico) onValores(repartirDespuesDeLaPrimera(total, primera, config.cantidad));
  };

  const cambiarValor = (i: number, valor: number) => {
    if (auto && i === 0) return onValores(repartirDespuesDeLaPrimera(total, valor, config.cantidad));
    const nuevos = ajustarCantidadValores(valores, config.cantidad);
    nuevos[i] = valor;
    onValores(nuevos);
  };

  /* Estado del resumen: siempre con ícono + texto, nunca solo color */
  const estado = cuadra
    ? { icono: "check" as const, texto: "Las cuotas cuadran con el total", clase: "border-exito-700 bg-exito-50 text-exito-800", barra: "bg-exito-700" }
    : auto && primera >= total && total > 0
      ? { icono: "alerta" as const, texto: "La cuota 1 cubre todo el total: bájala para repartir el resto", clase: "border-peligro-700 bg-peligro-50 text-peligro-800", barra: "bg-peligro-700" }
      : auto && primera === 0
        ? { icono: "info" as const, texto: "Escribe primero el valor de la cuota 1", clase: "border-alerta-700 bg-alerta-50 text-alerta-800", barra: "bg-marca-600" }
        : diferencia < 0
          ? { icono: "alerta" as const, texto: `Sobran ${pesos(-diferencia)}: baja el valor de alguna cuota`, clase: "border-peligro-700 bg-peligro-50 text-peligro-800", barra: "bg-peligro-700" }
          : { icono: "info" as const, texto: diferencia > 0 ? `Faltan ${pesos(diferencia)} por asignar` : "Escribe el valor de cada cuota", clase: "border-alerta-700 bg-alerta-50 text-alerta-800", barra: "bg-marca-600" };

  return (
    <fieldset aria-labelledby={tituloId} className="min-w-0">
      <legend id={tituloId} className="mb-3 text-2xl font-bold">
        {titulo}
      </legend>

      <Campo
        className="max-w-xs"
        etiqueta="Número de cuotas"
        type="number"
        inputMode="numeric"
        min={1}
        max={MAXIMO_CUOTAS}
        step={1}
        value={textoCantidad}
        onChange={(e) => cambiarCantidad(e.target.value)}
        // Al salir del campo con un valor inválido, vuelve al número de cuotas que realmente hay
        onBlur={() => setTextoCantidad(String(config.cantidad))}
        error={errorCantidad}
        ayuda={`Un número entero de 1 a ${MAXIMO_CUOTAS}.`}
        obligatorio
      />
      <p className="mt-2 text-base text-texto-suave">
        Elige la fecha de cada cuota abajo. Las cuotas nuevas empiezan un mes después de la anterior; puedes cambiar cualquier día.
      </p>

      {/* ------------------------- Resumen del reparto ------------------------- */}
      <section aria-label="Reparto del valor en cuotas" className="mt-5 overflow-hidden rounded-2xl border-2 border-linea bg-superficie">
        <div className="grid gap-4 p-4 sm:grid-cols-3 sm:p-5">
          <div>
            <p className="text-base font-bold text-texto-suave">{accion === "cobro" ? "Total del crédito" : "Total de la deuda"}</p>
            <p className="text-2xl font-bold">{pesos(total)}</p>
          </div>
          <div>
            <p className="text-base font-bold text-texto-suave">Asignado en cuotas</p>
            <p className="text-2xl font-bold">{pesos(asignado)}</p>
          </div>
          <div>
            <p className="text-base font-bold text-texto-suave">{diferencia < 0 ? "Sobra" : "Falta"}</p>
            <p className={`text-2xl font-bold ${diferencia < 0 ? "text-peligro-800" : diferencia > 0 ? "text-alerta-800" : "text-exito-800"}`}>
              {pesos(Math.abs(diferencia))}
            </p>
          </div>
        </div>

        <div className="px-4 sm:px-5">
          <div
            role="progressbar"
            aria-label="Porcentaje del total asignado en cuotas"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progreso}
            className="h-3 w-full overflow-hidden rounded-full bg-superficie-apagada"
          >
            <div className={`h-full rounded-full transition-all duration-300 ${estado.barra}`} style={{ width: `${progreso}%` }} />
          </div>
        </div>

        <div className="flex flex-col gap-4 p-4 sm:p-5 md:flex-row md:items-center md:justify-between">
          <p aria-live="polite" className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-lg font-bold ${estado.clase}`}>
            <Icono nombre={estado.icono} />
            {estado.texto}
          </p>

          {/* Interruptor accesible: role="switch" + texto Activado/Desactivado visible */}
          {hayVarias && (
            <button
              type="button"
              role="switch"
              aria-checked={config.automatico}
              aria-describedby={ayudaSwitchId}
              onClick={cambiarAutomatico}
              className="flex min-h-12 items-center gap-3 rounded-xl px-2 text-left text-lg font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-marca-600"
            >
              <span
                aria-hidden="true"
                className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border-2 transition-colors ${
                  config.automatico ? "border-marca-700 bg-marca-700" : "border-linea-fuerte bg-superficie-apagada"
                }`}
              >
                <span
                  className={`inline-block size-6 rounded-full bg-white shadow transition-transform duration-200 ${
                    config.automatico ? "translate-x-6" : "translate-x-0.5"
                  }`}
                />
              </span>
              <span>
                Distribuir automáticamente
                <span className="block text-base font-normal text-texto-suave">{config.automatico ? "Activado" : "Desactivado"}</span>
              </span>
            </button>
          )}
        </div>
        <p id={ayudaSwitchId} className="border-t-2 border-linea bg-superficie-apagada px-4 py-3 text-base text-texto-suave sm:px-5">
          {!hayVarias
            ? `Con una sola cuota, su valor debe ser el total ${accion === "cobro" ? "del crédito" : "de la deuda"}.`
            : auto
              ? "Tú escribes la cuota 1; lo que queda del total se reparte en partes iguales entre las demás (la última ajusta los pesos sobrantes). Desactívalo para escribir cada valor."
              : "Escribe el valor de cada cuota. Las cuotas deben sumar exactamente el total."}
        </p>
      </section>

      {error && (
        <p role="alert" className="mt-3 flex items-center gap-2 text-lg font-bold text-peligro-800">
          <Icono nombre="alerta" />
          {error}
        </p>
      )}

      {/* ------------------------------ Cuotas ------------------------------ */}
      <ol className="mt-4 space-y-3">
        {config.fechas.map((f, i) => {
          const valor = valores[i] ?? 0;
          const vencida = avisarVencidas && f !== "" && diaYaPaso(f);
          return (
            <li
              key={i}
              className={`grid grid-cols-[minmax(0,1fr)] gap-4 rounded-2xl border-2 bg-superficie p-4 md:grid-cols-[auto_minmax(0,1fr)_minmax(0,16rem)] md:items-start ${
                vencida ? "border-alerta-700" : "border-linea"
              }`}
            >
              <div className="flex items-center gap-3 md:flex-col md:items-center md:gap-1 md:pt-8">
                <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-full bg-marca-700 text-xl font-bold text-white">
                  {i + 1}
                </span>
                <p className="text-lg font-bold md:text-base">Cuota {i + 1}</p>
              </div>
              <div>
                <Campo
                  etiqueta={`Fecha de ${accion} de la cuota ${i + 1}`}
                  type="date"
                  value={soloDia(f)}
                  onChange={(e) => {
                    const fechas = [...config.fechas];
                    fechas[i] = e.target.value ? conHoraDeCobro(e.target.value) : "";
                    onCambio({ ...config, fechas });
                  }}
                  ayuda={f ? fechaLarga(new Date(f)) : undefined}
                  obligatorio
                />
                {vencida && (
                  <p className="mt-1 flex items-center gap-2 text-base font-bold text-alerta-800" role="status">
                    <Icono nombre="alerta" className="size-5" />
                    Esta cuota ya está vencida
                  </p>
                )}
              </div>
              {auto && i > 0 ? (
                <div>
                  <p className="mb-2 text-lg font-bold">Valor de la cuota {i + 1}</p>
                  <p className="flex min-h-12 items-center rounded-xl border-2 border-dashed border-linea-fuerte bg-superficie-apagada px-4 text-xl font-bold">
                    {pesos(valor)}
                  </p>
                  <p className="mt-1 text-base text-texto-suave">Repartido automáticamente</p>
                </div>
              ) : (
                <CampoDinero
                  etiqueta={`Valor de la cuota ${i + 1}`}
                  valor={valor}
                  onCambio={(v) => cambiarValor(i, v)}
                  obligatorio
                  ayuda={
                    auto && i === 0
                      ? "Las demás cuotas se calculan con lo que queda."
                      : valor > 0
                        ? undefined
                        : `Escribe cuánto ${accion === "cobro" ? "paga" : "pagas"} en esta cuota.`
                  }
                />
              )}
            </li>
          );
        })}
      </ol>
    </fieldset>
  );
}
