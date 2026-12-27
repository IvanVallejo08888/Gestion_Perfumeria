/** Pruebas del reparto del costo adicional en el precio de los productos. Ejecutar con: npm test */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { comprobarReparto, repartirAdicional, type LineaReparto } from "./repartoAdicional";

const linea = (precioLista: number, cantidad = 1, productoId = `p${precioLista}-${cantidad}`): LineaReparto => ({ productoId, precioLista, cantidad });
const precios = (lineas: LineaReparto[], adicional: number) => repartirAdicional(lineas, adicional).map((f) => f.precioUnitarioFinal);
const total = (lineas: LineaReparto[], adicional: number) => repartirAdicional(lineas, adicional).reduce((a, f) => a + f.subtotalFinal, 0);

describe("repartirAdicional: ejemplos", () => {
  it("1 producto de $ 40.000 + $ 10.000 → $ 50.000", () => {
    assert.deepEqual(precios([linea(40000)], 10000), [50000]);
  });
  it("$ 40.000 y $ 30.000 + $ 10.000 → $ 45.000 y $ 35.000", () => {
    assert.deepEqual(precios([linea(40000), linea(30000)], 10000), [45000, 35000]);
  });
  it("$ 40.000, $ 30.000 y $ 20.000 + $ 15.000 → $ 45.000, $ 35.000 y $ 25.000", () => {
    assert.deepEqual(precios([linea(40000), linea(30000), linea(20000)], 15000), [45000, 35000, 25000]);
  });
  it("$ 40.000, $ 30.000 y $ 20.000 + $ 10.000 → $ 44.000, $ 33.000 y $ 23.000 (total $ 100.000)", () => {
    const l = [linea(40000), linea(30000), linea(20000)];
    assert.deepEqual(precios(l, 10000), [44000, 33000, 23000]);
    assert.equal(total(l, 10000), 100000);
  });
  it("$ 40.000 x2 y $ 30.000 x1 + $ 10.000 → $ 43.000 c/u (x2 = $ 86.000) y $ 34.000 (total $ 120.000)", () => {
    const l = [linea(40000, 2), linea(30000, 1)];
    const filas = repartirAdicional(l, 10000);
    assert.equal(filas.length, 2);
    assert.equal(filas[0].precioUnitarioFinal, 43000);
    assert.equal(filas[0].subtotalFinal, 86000);
    assert.equal(filas[1].precioUnitarioFinal, 34000);
    assert.equal(total(l, 10000), 120000);
  });
  it("$ 50.000 + $ 0 → sin cambios", () => {
    const [f] = repartirAdicional([linea(50000)], 0);
    assert.equal(f.precioUnitarioFinal, 50000);
    assert.equal(f.adicionalPorUnidad, 0);
  });
  it("$ 7.350 entre 4 unidades → todo entero y la suma exacta", () => {
    const l = [linea(10000), linea(20000), linea(30000), linea(40000)];
    const filas = repartirAdicional(l, 7350);
    assert.equal(comprobarReparto(l, 7350, filas), null);
    assert.ok(filas.every((f) => Number.isInteger(f.precioUnitarioFinal)));
    // Bloques de $ 50: 147 bloques → 36 a cada unidad ($ 1.800) y 3 sobrantes a las 3 más caras
    assert.deepEqual(
      filas.map((f) => f.adicionalPorUnidad),
      [1800, 1850, 1850, 1850],
    );
    // $ 7.350 entre 4 unidades de una misma línea x4: también entero y exacto
    const x4 = [linea(30000, 4)];
    assert.equal(comprobarReparto(x4, 7350, repartirAdicional(x4, 7350)), null);
  });
});

describe("repartirAdicional: casos límite", () => {
  it("empate de precio: el sobrante va al que se agregó primero", () => {
    const l = [linea(30000, 1, "a"), linea(30000, 1, "b")];
    assert.deepEqual(precios(l, 1000), [31000, 30000]);
  });
  it("adicional menor que el número de unidades ($ 2 entre 3 perfumes)", () => {
    const l = [linea(10000), linea(30000), linea(20000)];
    assert.deepEqual(precios(l, 2), [10000, 30001, 20001]);
  });
  it("lo que no alcanza para una línea completa pasa al bloque siguiente ($ 3.000 en una línea x2)", () => {
    const filas = repartirAdicional([linea(40000, 2)], 3000);
    assert.equal(filas.length, 1);
    assert.equal(filas[0].precioUnitarioFinal, 41500);
  });
  it("último recurso: $ 1 con una única línea x2 → dos filas «x1 $ 45.001» y «x1 $ 45.000»", () => {
    const l = [linea(45000, 2, "a")];
    const filas = repartirAdicional(l, 1);
    assert.deepEqual(
      filas.map((f) => [f.productoId, f.cantidad, f.precioUnitarioFinal]),
      [
        ["a", 1, 45001],
        ["a", 1, 45000],
      ],
    );
    assert.equal(comprobarReparto(l, 1, filas), null);
  });
  it("muchos productos: cada línea mantiene su cantidad y la suma cuadra", () => {
    const l = Array.from({ length: 25 }, (_, i) => linea(10000 + i * 1000, (i % 3) + 1, `p${i}`));
    const filas = repartirAdicional(l, 123457);
    assert.equal(comprobarReparto(l, 123457, filas), null);
  });
  it("sin productos y sin adicional: nada; con adicional: error", () => {
    assert.deepEqual(repartirAdicional([], 0), []);
    assert.throws(() => repartirAdicional([], 1000));
  });
  it("rechaza adicionales con decimales o negativos", () => {
    assert.throws(() => repartirAdicional([linea(1000)], 10.5));
    assert.throws(() => repartirAdicional([linea(1000)], -1));
  });
  it("comprobarReparto detecta un reparto que no cuadra", () => {
    const l = [linea(40000)];
    const filas = repartirAdicional(l, 10000);
    assert.notEqual(comprobarReparto(l, 9000, filas), null);
  });
});

/** Generador pseudoaleatorio con semilla (las pruebas fallan siempre igual si algo se rompe). */
function aleatorio(semilla: number) {
  let s = semilla >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe("repartirAdicional: 1.000 casos aleatorios", () => {
  it("siempre cumple el invariante, sin decimales y con las unidades de cada línea iguales", () => {
    const azar = aleatorio(20261227);
    const entero = (min: number, max: number) => min + Math.floor(azar() * (max - min + 1));
    let divididas = 0;
    for (let caso = 0; caso < 1000; caso++) {
      const cuantas = entero(1, 6);
      // Precios redondos y no redondos, con empates frecuentes
      const lineas = Array.from({ length: cuantas }, (_, i) =>
        linea(azar() < 0.3 ? 30000 : entero(1, 500) * (azar() < 0.5 ? 1000 : 1) + entero(0, 1) * 1, entero(1, 5), `p${i}`),
      );
      const adicional = [0, entero(1, 9), entero(1, 200) * 50, entero(1, 300000)][entero(0, 3)];
      const filas = repartirAdicional(lineas, adicional);
      const error = comprobarReparto(lineas, adicional, filas);
      assert.equal(error, null, `caso ${caso}: ${error} ${JSON.stringify({ lineas, adicional })}`);
      for (const f of filas) assert.ok(Number.isInteger(f.precioUnitarioFinal) && Number.isInteger(f.subtotalFinal));
      // Cada línea: una fila (todas sus unidades al mismo precio) o dos filas (división de último recurso)
      const porLinea = lineas.map((_, i) => filas.filter((f) => f.indiceLinea === i));
      const partidas = porLinea.filter((f) => f.length === 2);
      assert.ok(partidas.length <= 1, `caso ${caso}: se dividió más de una línea`);
      for (const p of partidas) {
        // Solo con un sobrante de pesos sueltos: las dos filas difieren en $ 1
        assert.equal(p[0].precioUnitarioFinal - p[1].precioUnitarioFinal, 1);
        divididas++;
      }
      // Reparto parejo: cada unidad recibe a lo sumo un bloque sobrante por ronda ($ 1.000, 500, 100, 50 y 1),
      // así que entre dos unidades la diferencia de adicional nunca pasa de $ 1.651
      const extras = filas.map((f) => f.adicionalPorUnidad);
      assert.ok(Math.max(...extras) - Math.min(...extras) <= 1651, `caso ${caso}: reparto disparejo ${JSON.stringify(extras)}`);
    }
    // El generador produce casos de último recurso (la prueba también los cubre)
    assert.ok(divididas > 0);
  });
});
