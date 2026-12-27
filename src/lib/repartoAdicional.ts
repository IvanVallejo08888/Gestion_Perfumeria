/**
 * Reparto del COSTO ADICIONAL dentro del precio de los productos (venta de contado y crédito).
 *
 * El cliente NUNCA ve el costo adicional: se suma al precio de cada perfume y en la factura solo
 * aparece el precio final de cada producto y el total. Función pura, compartida por el navegador
 * (vista previa del formulario) y el servidor (que SIEMPRE recalcula y verifica: nunca confía en
 * los valores del navegador). Todo el dinero es entero, en pesos.
 *
 * Reglas:
 *  1. Se reparte por UNIDAD vendida, en partes iguales (no en proporción al precio).
 *     Ejemplo: 2 perfumes y $ 10.000 → $ 5.000 a cada uno.
 *  2. Se reparte en bloques redondos: se prueba con $ 1.000, $ 500, $ 100, $ 50 y $ 1, y se usa el
 *     primero que divide exactamente lo que falta por repartir.
 *  3. Con U unidades y B bloques: cada unidad recibe floor(B / U) bloques y sobran R = B % U.
 *  4. Los R bloques que sobran se dan uno a uno a las unidades de los productos MÁS CAROS primero
 *     (con empate de precio, en el orden en que se agregaron).
 *  5. Todas las unidades de una línea quedan con el mismo precio: un bloque sobrante solo se le da a
 *     una línea si alcanza para TODAS sus unidades (una línea x2 necesita 2 bloques). Lo que no
 *     alcanza para ninguna línea completa se vuelve a repartir con el siguiente bloque más pequeño.
 *     ÚLTIMO RECURSO (solo con bloques de $ 1, por ejemplo $ 1 que sobra con una única línea x2):
 *     la línea más cara que no recibió bloque se divide en DOS filas del mismo producto, por ejemplo
 *     «x1 $ 45.001» y «x1 $ 45.000». Basta con dividir una sola línea (ver dividirLinea).
 *  6. Invariante (se verifica con comprobarReparto; el servidor no registra la factura si falla):
 *     suma(subtotalFinal) === suma(precioLista × cantidad) + adicional, y todo precio final es un
 *     entero positivo.
 */

/** Bloques en los que se reparte el adicional, del más grande al más pequeño. */
export const BLOQUES_ADICIONAL = [1000, 500, 100, 50, 1] as const;

export interface LineaReparto {
  productoId: string;
  /** Precio del inventario (entero, en pesos). */
  precioLista: number;
  cantidad: number;
}

export interface FilaReparto {
  productoId: string;
  precioLista: number;
  cantidad: number;
  /** Lo que se le sumó a cada unidad (uso interno: el cliente no lo ve). */
  adicionalPorUnidad: number;
  /** precioLista + adicionalPorUnidad: el precio que ve el cliente. */
  precioUnitarioFinal: number;
  /** precioUnitarioFinal × cantidad. */
  subtotalFinal: number;
  /** Posición de la línea de entrada de la que sale esta fila (una línea dividida da dos filas). */
  indiceLinea: number;
}

/**
 * Reparte `adicional` entre las líneas. Devuelve las filas en el orden de las líneas de entrada;
 * una línea dividida (último recurso) da dos filas seguidas: primero la que lleva el peso extra.
 */
export function repartirAdicional(lineas: LineaReparto[], adicional: number): FilaReparto[] {
  if (!Number.isInteger(adicional) || adicional < 0) throw new Error("El costo adicional debe ser un entero mayor o igual a cero.");
  for (const l of lineas) {
    if (!Number.isInteger(l.precioLista) || l.precioLista < 0) throw new Error("El precio de un producto no es válido.");
    if (!Number.isInteger(l.cantidad) || l.cantidad < 1) throw new Error("La cantidad de un producto no es válida.");
  }
  const unidades = lineas.reduce((acc, l) => acc + l.cantidad, 0);
  if (unidades === 0) {
    if (adicional > 0) throw new Error("No hay productos entre los cuales repartir el costo adicional.");
    return [];
  }

  // Lo que se suma a cada unidad de cada línea
  const extra = lineas.map(() => 0);
  // Orden para los bloques sobrantes: más caro primero; con empate, el que se agregó antes (orden estable)
  const orden = lineas.map((_, i) => i).sort((a, b) => lineas[b].precioLista - lineas[a].precioLista || a - b);

  let restante = adicional;
  /** Líneas que recibieron un bloque sobrante en la última ronda (la de bloques de $ 1). */
  let favorecidas = new Set<number>();
  for (const bloque of BLOQUES_ADICIONAL) {
    if (restante === 0) break;
    if (restante % bloque !== 0) continue;
    const bloques = restante / bloque;
    // Paso 3: partes iguales para todas las unidades
    const porUnidad = Math.floor(bloques / unidades);
    if (porUnidad > 0) for (let i = 0; i < lineas.length; i++) extra[i] += porUnidad * bloque;
    // Pasos 4 y 5: los sobrantes, a las líneas más caras cuyas unidades alcancen a recibir uno cada una
    let sobran = bloques - porUnidad * unidades;
    favorecidas = new Set<number>();
    for (const i of orden) {
      if (sobran === 0) break;
      if (lineas[i].cantidad <= sobran) {
        extra[i] += bloque;
        sobran -= lineas[i].cantidad;
        favorecidas.add(i);
      }
    }
    restante = sobran * bloque;
  }

  // Filas finales (todas las líneas completas)
  const fila = (i: number, cantidad: number, adicionalPorUnidad: number): FilaReparto => {
    const precioUnitarioFinal = lineas[i].precioLista + adicionalPorUnidad;
    return {
      productoId: lineas[i].productoId,
      precioLista: lineas[i].precioLista,
      cantidad,
      adicionalPorUnidad,
      precioUnitarioFinal,
      subtotalFinal: precioUnitarioFinal * cantidad,
      indiceLinea: i,
    };
  };

  // Paso 5, último recurso: quedaron `restante` pesos (siempre menos que la cantidad de cada línea
  // sin favorecer). Se divide la línea más cara que no recibió bloque: `restante` unidades con $ 1 más.
  const dividir = restante > 0 ? orden.find((i) => !favorecidas.has(i) && lineas[i].cantidad > restante) : undefined;
  if (restante > 0 && dividir === undefined) throw new Error("No se pudo repartir el costo adicional.");

  const filas: FilaReparto[] = [];
  lineas.forEach((l, i) => {
    if (i === dividir) {
      filas.push(fila(i, restante, extra[i] + 1), fila(i, l.cantidad - restante, extra[i]));
    } else {
      filas.push(fila(i, l.cantidad, extra[i]));
    }
  });
  return filas;
}

/**
 * Verifica el invariante del reparto. Devuelve null si todo cuadra o el motivo si algo falla.
 * El servidor la usa antes de guardar la factura (si falla, no se registra nada).
 */
export function comprobarReparto(lineas: LineaReparto[], adicional: number, filas: FilaReparto[]): string | null {
  const totalLista = lineas.reduce((acc, l) => acc + l.precioLista * l.cantidad, 0);
  const totalFinal = filas.reduce((acc, f) => acc + f.subtotalFinal, 0);
  if (totalFinal !== totalLista + adicional) return `La suma de los productos (${totalFinal}) no es igual a la lista más el adicional (${totalLista + adicional}).`;
  for (const f of filas) {
    if (!Number.isInteger(f.precioUnitarioFinal) || f.precioUnitarioFinal <= 0) return "Un precio final no es un entero positivo.";
    if (f.precioUnitarioFinal !== f.precioLista + f.adicionalPorUnidad || f.subtotalFinal !== f.precioUnitarioFinal * f.cantidad) {
      return "Una fila del reparto no cuadra.";
    }
    if (!Number.isInteger(f.cantidad) || f.cantidad < 1) return "Una fila del reparto tiene una cantidad no válida.";
  }
  // Cada línea conserva su cantidad total (dividida o no) y queda en una o dos filas
  for (let i = 0; i < lineas.length; i++) {
    const deLinea = filas.filter((f) => f.indiceLinea === i);
    if (deLinea.length < 1 || deLinea.length > 2) return "Una línea del reparto quedó mal dividida.";
    if (deLinea.reduce((acc, f) => acc + f.cantidad, 0) !== lineas[i].cantidad) return "Una línea del reparto cambió de cantidad.";
  }
  return null;
}

/**
 * Subtotal que ve el CLIENTE: el total antes del descuento, con el costo adicional ya incluido.
 *  - Facturas nuevas: es la suma de los productos (que ya traen el adicional repartido).
 *  - Facturas ANTERIORES al reparto (el adicional iba en una línea aparte): es subtotal + adicional.
 *    Sus productos se muestran como se guardaron y el total no cambia, pero ya no aparece la línea
 *    «Costo adicional»: así ninguna factura, nueva o antigua, le muestra el adicional al cliente.
 * Las dos salen de la misma cuenta, porque total = subtotal + adicional − descuento.
 */
export function subtotalParaCliente(f: { total: number; descuento: number }): number {
  return f.total + f.descuento;
}
