/** Pruebas del valor de las cuotas. Ejecutar con: npm test */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ajustarCantidadValores,
  ajustarFechasCuotas,
  conHoraDeCobro,
  diaYaPaso,
  leerNumeroCuotas,
  repartirDespuesDeLaPrimera,
  resumirCuotas,
  revisarValoresCuotas,
  soloDia,
  sumarMeses,
} from "./cuotas";

// El reparto en partes iguales (repartirEnCuotas) tiene sus pruebas en deudas.test.ts

describe("repartirDespuesDeLaPrimera", () => {
  it("reparte lo que queda entre las cuotas 2..N", () => {
    assert.deepEqual(repartirDespuesDeLaPrimera(250_000, 100_000, 3), [100_000, 75_000, 75_000]);
  });
  it("la última cuota absorbe el redondeo y la suma da el total", () => {
    const v = repartirDespuesDeLaPrimera(200_000, 100_000, 4);
    assert.deepEqual(v, [100_000, 33_333, 33_333, 33_334]);
    assert.equal(v.reduce((s, x) => s + x, 0), 200_000);
  });
  it("con la cuota 1 vacía, las demás quedan en 0", () => {
    assert.deepEqual(repartirDespuesDeLaPrimera(250_000, 0, 3), [0, 0, 0]);
  });
  it("si la cuota 1 cubre o supera el total, las demás quedan en 0", () => {
    assert.deepEqual(repartirDespuesDeLaPrimera(250_000, 250_000, 3), [250_000, 0, 0]);
    assert.deepEqual(repartirDespuesDeLaPrimera(250_000, 300_000, 2), [300_000, 0]);
  });
  it("con una sola cuota devuelve solo la primera", () => {
    assert.deepEqual(repartirDespuesDeLaPrimera(250_000, 90_000, 1), [90_000]);
  });
});

describe("ajustarCantidadValores", () => {
  it("conserva lo escrito y agrega cuotas en 0", () => {
    assert.deepEqual(ajustarCantidadValores([50_000, 20_000], 4), [50_000, 20_000, 0, 0]);
  });
  it("recorta si hay menos cuotas", () => {
    assert.deepEqual(ajustarCantidadValores([50_000, 20_000, 10_000], 2), [50_000, 20_000]);
  });
});

describe("resumirCuotas", () => {
  it("calcula asignado, diferencia y cuotas sin valor", () => {
    assert.deepEqual(resumirCuotas([60_000, 0, 20_000], 100_000), { asignado: 80_000, diferencia: 20_000, sinValor: [2] });
  });
});

describe("revisarValoresCuotas", () => {
  it("acepta valores que suman el total", () => {
    assert.equal(revisarValoresCuotas([50_000, 30_000, 20_000], 100_000), null);
  });
  it("pide las cuotas sin valor", () => {
    assert.match(revisarValoresCuotas([100_000, 0], 100_000) ?? "", /cuota 2/);
    assert.match(revisarValoresCuotas([0, 0, 100_000], 100_000) ?? "", /cuotas 1, 2/);
  });
  it("avisa cuando falta o sobra dinero", () => {
    assert.match(revisarValoresCuotas([40_000, 40_000], 100_000) ?? "", /faltan/);
    assert.match(revisarValoresCuotas([60_000, 60_000], 100_000) ?? "", /sobran/);
  });
  it("rechaza listas vacías, negativos y decimales", () => {
    assert.ok(revisarValoresCuotas([], 100_000));
    assert.ok(revisarValoresCuotas([-10, 100_010], 100_000));
    assert.ok(revisarValoresCuotas([50_000.5, 49_999.5], 100_000));
  });
});

describe("fechas de las cuotas", () => {
  it("convierte entre día y fecha con hora de cobro", () => {
    assert.equal(conHoraDeCobro("2026-12-30"), "2026-12-30T10:00");
    assert.equal(soloDia("2026-12-30T10:00"), "2026-12-30");
  });
  it("suma meses respetando el fin de mes y el cambio de año", () => {
    assert.equal(sumarMeses("2027-01-31", 1), "2027-02-28");
    assert.equal(sumarMeses("2028-01-31", 1), "2028-02-29");
    assert.equal(sumarMeses("2026-12-15", 1), "2027-01-15");
  });
  it("al subir la cantidad conserva las fechas y agrega una por mes", () => {
    assert.deepEqual(ajustarFechasCuotas(["2026-12-20T10:00"], 3), ["2026-12-20T10:00", "2027-01-20T10:00", "2027-02-20T10:00"]);
  });
  it("al bajar la cantidad recorta", () => {
    assert.deepEqual(ajustarFechasCuotas(["2026-12-20T10:00", "2027-01-20T10:00"], 1), ["2026-12-20T10:00"]);
  });
  it("sin fechas, la primera es dentro de un mes", () => {
    assert.deepEqual(ajustarFechasCuotas([], 2, new Date(2026, 11, 22)), ["2027-01-22T10:00", "2027-02-22T10:00"]);
  });
  it("una fecha que la persona dejó vacía se conserva; la cuota nueva parte de hoy", () => {
    assert.deepEqual(ajustarFechasCuotas([""], 2, new Date(2026, 11, 22)), ["", "2027-01-22T10:00"]);
  });
  it("el día de hoy todavía es vigente; ayer, vacío o dañado ya pasó", () => {
    const ahora = new Date(2026, 11, 22, 18, 30).getTime();
    assert.equal(diaYaPaso("2026-12-22T10:00", ahora), false);
    assert.equal(diaYaPaso("2026-12-23T10:00", ahora), false);
    assert.equal(diaYaPaso("2026-12-21T10:00", ahora), true);
    assert.equal(diaYaPaso("", ahora), true);
    assert.equal(diaYaPaso("2026-13-45T10:00", ahora), true);
  });
});

describe("leerNumeroCuotas", () => {
  it("acepta enteros positivos hasta 60", () => {
    assert.equal(leerNumeroCuotas("1"), 1);
    assert.equal(leerNumeroCuotas(" 12 "), 12);
    assert.equal(leerNumeroCuotas("60"), 60);
  });
  it("rechaza vacío, cero, decimales, negativos, texto y más de 60", () => {
    for (const t of ["", "0", "2.5", "2,5", "-3", "abc", "61", "1e2"]) assert.equal(leerNumeroCuotas(t), null, t);
  });
});
