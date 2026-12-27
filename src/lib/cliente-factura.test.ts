/** Pruebas de los datos opcionales del cliente en la factura. Ejecutar con: npm test */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONSUMIDOR_FINAL, nombreCliente, sinNombreNiTelefono } from "./cliente-factura";

describe("nombreCliente", () => {
  it("sin nombre: «Consumidor final»", () => {
    assert.equal(nombreCliente(null), CONSUMIDOR_FINAL);
    assert.equal(nombreCliente("  "), CONSUMIDOR_FINAL);
    assert.equal(nombreCliente(undefined), "Consumidor final");
  });
  it("con nombre: el nombre", () => {
    assert.equal(nombreCliente("Ana Ruiz"), "Ana Ruiz");
  });
});

describe("sinNombreNiTelefono (confirmación del crédito sin datos)", () => {
  it("pide confirmar solo si faltan los dos", () => {
    assert.equal(sinNombreNiTelefono({ nombre: "", telefono: "" }), true);
    assert.equal(sinNombreNiTelefono({ nombre: null, telefono: null }), true);
    assert.equal(sinNombreNiTelefono({ nombre: "Ana", telefono: null }), false);
    assert.equal(sinNombreNiTelefono({ nombre: null, telefono: "3001234567" }), false);
  });
});
