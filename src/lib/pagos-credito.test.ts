/** Pruebas del resumen de pagos de un crédito (fuente única de abonado y saldo). Ejecutar con: npm test */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { abonosParaFactura, resumenPagosCredito, type AbonoPago } from "./pagos-credito";

/** Abono de prueba; «n» define el orden (minutos después de las 7:00 UTC del 20 de noviembre). */
function abono(valor: number, n: number, extra: Partial<AbonoPago> = {}): AbonoPago {
  const creadoEn = new Date(Date.UTC(2026, 10, 20, 7, n)).toISOString();
  return { id: `a${n}`, valor, medioPago: "EFECTIVO", valorEfectivo: valor, valorTransferencia: 0, creadoEn, anulado: false, recibidoPor: "Ivan", ...extra };
}

const CREDITO = { total: 140000, completadaEn: null };

describe("resumenPagosCredito", () => {
  it("sin abonos: saldo igual al total y nada abonado", () => {
    const r = resumenPagosCredito(CREDITO, []);
    assert.equal(r.totalCredito, 140000);
    assert.equal(r.totalAbonado, 0);
    assert.equal(r.saldoPendiente, 140000);
    assert.equal(r.cantidadAbonos, 0);
    assert.equal(r.ultimoAbono, null);
    assert.deepEqual(r.abonos, []);
    assert.equal(r.pagadoCompletamente, false);
    assert.equal(r.fechaPago, null);
  });

  it("1 abono", () => {
    const r = resumenPagosCredito(CREDITO, [abono(10000, 1)]);
    assert.equal(r.totalAbonado, 10000);
    assert.equal(r.saldoPendiente, 130000);
    assert.equal(r.cantidadAbonos, 1);
    assert.equal(r.ultimoAbono?.valor, 10000);
    assert.equal(r.ultimoAbono?.medioPago, "EFECTIVO");
  });

  it("varios abonos: suma todos y los ordena del más antiguo al más reciente", () => {
    // Llegan desordenados (la consulta los trae del más reciente al más antiguo)
    const r = resumenPagosCredito(CREDITO, [abono(5000, 3), abono(10000, 1), abono(20000, 2)]);
    assert.equal(r.totalAbonado, 35000);
    assert.equal(r.saldoPendiente, 105000);
    assert.deepEqual(r.abonos.map((a) => a.id), ["a1", "a2", "a3"]);
    assert.equal(r.ultimoAbono?.id, "a3");
  });

  it("un abono anulado no cuenta ni aparece en la lista", () => {
    const r = resumenPagosCredito(CREDITO, [abono(10000, 1), abono(50000, 2, { anulado: true })]);
    assert.equal(r.totalAbonado, 10000);
    assert.equal(r.saldoPendiente, 130000);
    assert.equal(r.cantidadAbonos, 1);
    assert.equal(r.ultimoAbono?.id, "a1");
  });

  it("pagado por completo: saldo 0 y fecha de pago guardada", () => {
    const r = resumenPagosCredito({ total: 140000, completadaEn: "2026-11-21T15:00:00.000Z" }, [abono(20000, 1), abono(120000, 2)]);
    assert.equal(r.saldoPendiente, 0);
    assert.equal(r.pagadoCompletamente, true);
    assert.equal(r.fechaPago, "2026-11-21T15:00:00.000Z");
  });

  it("pagado sin fecha guardada: usa la del último abono", () => {
    const r = resumenPagosCredito(CREDITO, [abono(140000, 4)]);
    assert.equal(r.fechaPago, abono(0, 4).creadoEn);
  });

  it("el saldo nunca es negativo (datos de más)", () => {
    const r = resumenPagosCredito(CREDITO, [abono(100000, 1), abono(100000, 2)]);
    assert.equal(r.saldoPendiente, 0);
    assert.equal(r.totalAbonado, 200000);
  });

  it("hasta un abono: valores justo después de ese abono", () => {
    const abonos = [abono(10000, 1), abono(10000, 2), abono(120000, 3)];
    const r1 = resumenPagosCredito({ total: 140000, completadaEn: "2026-11-21T15:00:00.000Z" }, abonos, "a1");
    assert.equal(r1.totalAbonado, 10000);
    assert.equal(r1.saldoPendiente, 130000);
    assert.equal(r1.pagadoCompletamente, false);
    assert.equal(r1.fechaPago, null);
    const r3 = resumenPagosCredito({ total: 140000, completadaEn: "2026-11-21T15:00:00.000Z" }, abonos, "a3");
    assert.equal(r3.pagadoCompletamente, true);
    // La fecha de pago es la de ese abono
    assert.equal(r3.fechaPago, abonos[2].creadoEn);
  });

  it("no expone la marca de anulado en la lista", () => {
    const r = resumenPagosCredito(CREDITO, [abono(10000, 1)]);
    assert.equal("anulado" in r.abonos[0], false);
  });
});

describe("abonosParaFactura", () => {
  const lista = (n: number) => resumenPagosCredito(CREDITO, Array.from({ length: n }, (_, i) => abono(1000, i + 1))).abonos;

  it("6 o menos: todos", () => {
    assert.deepEqual(abonosParaFactura(lista(6)), { visibles: lista(6), anteriores: 0 });
  });
  it("más de 6: los 5 últimos y cuántos anteriores", () => {
    const { visibles, anteriores } = abonosParaFactura(lista(9));
    assert.equal(visibles.length, 5);
    assert.equal(visibles[0].id, "a5");
    assert.equal(visibles[4].id, "a9");
    assert.equal(anteriores, 4);
  });
});
