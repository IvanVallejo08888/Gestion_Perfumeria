/**
 * Reglas del valor de las cuotas (crédito de la factura y plan de pagos de una deuda).
 * La persona escribe el valor de cada cuota (o activa "Distribuir automáticamente").
 * Las usan el navegador (para avisar al instante) y el servidor, que revisa los valores
 * contra el total que ÉL calcula: nunca confía en lo que envía el navegador.
 * El reparto en partes iguales y la revisión de la suma viven en ./deudas (no se duplican).
 */
import { repartirEnCuotas, validarPlanCuotas } from "./deudas";

/**
 * "Distribuir automáticamente": la cuota 1 la escribe la persona y lo que queda del total
 * se reparte en partes iguales entre las cuotas 2..N (la última absorbe el redondeo).
 * Si la cuota 1 está vacía o ya cubre el total, las demás quedan en 0.
 */
export function repartirDespuesDeLaPrimera(total: number, primera: number, cantidad: number): number[] {
  if (cantidad <= 0) return [];
  const resto = total - primera;
  const demas = primera > 0 && resto > 0 ? repartirEnCuotas(resto, cantidad - 1) : Array<number>(cantidad - 1).fill(0);
  return [primera, ...demas];
}

/** Ajusta la lista al nuevo número de cuotas: conserva lo escrito y deja en 0 las nuevas. */
export function ajustarCantidadValores(valores: number[], cantidad: number): number[] {
  return Array.from({ length: cantidad }, (_, i) => valores[i] ?? 0);
}

export interface ResumenCuotas {
  asignado: number;
  /** Positivo: falta por asignar. Negativo: sobra. */
  diferencia: number;
  /** Números (1, 2…) de las cuotas que siguen en 0. */
  sinValor: number[];
}

export function resumirCuotas(valores: number[], total: number): ResumenCuotas {
  const asignado = valores.reduce((s, v) => s + v, 0);
  const sinValor = valores.flatMap((v, i) => (v > 0 ? [] : [i + 1]));
  return { asignado, diferencia: total - asignado, sinValor };
}

/**
 * Mensaje para la persona si los valores no cuadran con el total (null si todo está bien).
 * Primero dice QUÉ cuotas faltan por escribir; la suma la revisa validarPlanCuotas.
 */
export function revisarValoresCuotas(valores: number[], total: number): string | null {
  if (valores.length === 0) return "Un crédito debe tener al menos una cuota.";
  if (valores.some((v) => !Number.isInteger(v) || v < 0)) return "El valor de cada cuota debe ser un número entero positivo.";
  const { sinValor } = resumirCuotas(valores, total);
  if (sinValor.length === 1) return `Escribe el valor de la cuota ${sinValor[0]}.`;
  if (sinValor.length > 1) return `Escribe el valor de las cuotas ${sinValor.join(", ")}.`;
  return validarPlanCuotas(total, valores);
}

/* ------------------------------ Fechas de las cuotas ------------------------------ */
/*
 * La persona elige solo el DÍA de cada cuota (un <input type="date">). Internamente la fecha
 * se guarda como "AAAA-MM-DDT10:00" (hora local del navegador): así el formulario, el borrador
 * y la API siguen recibiendo fecha y hora, y los recordatorios de cobro salen a las 10:00 a. m.
 */

/** Hora a la que vence cada cuota (formato HH:mm). */
export const HORA_COBRO = "10:00";

/** Máximo de cuotas (el mismo límite que valida el servidor). */
export const MAXIMO_CUOTAS = 60;

const dos = (n: number) => String(n).padStart(2, "0");

/** "AAAA-MM-DD" en hora local del navegador (formato de <input type="date">). */
export function aInputFecha(valor: Date): string {
  return `${valor.getFullYear()}-${dos(valor.getMonth() + 1)}-${dos(valor.getDate())}`;
}

/** Día elegido → fecha de la cuota ("2026-12-30" → "2026-12-30T10:00"). */
export function conHoraDeCobro(dia: string): string {
  return `${dia}T${HORA_COBRO}`;
}

/** Fecha de la cuota → día para el <input type="date"> ("2026-12-30T10:00" → "2026-12-30"). */
export function soloDia(fecha: string): string {
  return fecha.slice(0, 10);
}

/** Suma meses a un día "AAAA-MM-DD"; respeta el fin de mes (31 ene + 1 mes = 28/29 feb). */
export function sumarMeses(dia: string, meses: number): string {
  const [a, m, d] = dia.split("-").map(Number);
  const ultimoDia = new Date(a, m - 1 + meses + 1, 0).getDate();
  return aInputFecha(new Date(a, m - 1 + meses, Math.min(d, ultimoDia)));
}

/**
 * Fechas al cambiar el número de cuotas: se conservan las que ya están; las nuevas se agregan
 * un mes después de la anterior (luego se pueden cambiar a mano). Si aún no hay ninguna,
 * la primera es dentro de un mes a partir de `desde`.
 */
export function ajustarFechasCuotas(fechas: string[], cantidad: number, desde: Date = new Date()): string[] {
  const lista = fechas.slice(0, Math.max(0, cantidad));
  while (lista.length < cantidad) {
    const anterior = lista.length > 0 ? soloDia(lista[lista.length - 1]) : aInputFecha(desde);
    // Si la fecha anterior está vacía o dañada, se parte de hoy
    const base = /^\d{4}-\d{2}-\d{2}$/.test(anterior) ? anterior : aInputFecha(desde);
    lista.push(conHoraDeCobro(sumarMeses(base, 1)));
  }
  return lista;
}

/** true si el DÍA de la cuota ya pasó (hoy todavía cuenta como vigente). Fecha vacía o dañada = true. */
export function diaYaPaso(fecha: string, ahora: number = Date.now()): boolean {
  const dia = soloDia(fecha);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || Number.isNaN(new Date(dia).getTime())) return true;
  return dia < aInputFecha(new Date(ahora));
}

/** Lo que escribe la persona en «Número de cuotas»: entero de 1 a MAXIMO_CUOTAS, o null si no es válido. */
export function leerNumeroCuotas(texto: string): number | null {
  if (!/^\d+$/.test(texto.trim())) return null;
  const n = Number(texto);
  return n >= 1 && n <= MAXIMO_CUOTAS ? n : null;
}
