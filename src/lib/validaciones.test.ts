/** Pruebas de los mensajes de validación del cliente. Ejecutar con: npm test */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clienteFacturaSchema, clienteSchema } from "./validaciones";

function mensajes(datos: Record<string, string>) {
  const r = clienteSchema.safeParse(datos);
  assert.equal(r.success, false);
  return Object.fromEntries(r.error!.issues.map((i) => [String(i.path[0]), i.message]));
}

describe("clienteSchema", () => {
  it("concuerda el género del mensaje de obligatorio", () => {
    const m = mensajes({ identificacion: "12345", nombre: "", telefono: "3001234567", direccion: "", sector: "" });
    assert.equal(m.direccion, "La dirección de residencia es obligatoria.");
    assert.equal(m.nombre, "El nombre completo es obligatorio.");
    assert.equal(m.sector, "El sector es obligatorio.");
  });
  it("concuerda el género del mensaje de demasiado largo", () => {
    const m = mensajes({ identificacion: "12345", nombre: "Ana", telefono: "3001234567", direccion: "x".repeat(161), sector: "Centro" });
    assert.equal(m.direccion, "La dirección de residencia es demasiado larga.");
  });
  it("usa «celular» y «cédula» en los mensajes", () => {
    const m = mensajes({ identificacion: "1", nombre: "Ana", telefono: "12", direccion: "Calle 1", sector: "Centro" });
    assert.equal(m.identificacion, "La cédula debe tener solo números (entre 5 y 15 dígitos).");
    assert.equal(m.telefono, "Escribe un número de celular válido (7 a 15 dígitos).");
  });

  it("empresa opcional: vacía o con solo espacios se guarda como null", () => {
    const base = { identificacion: "12345", nombre: "Ana", telefono: "3001234567", direccion: "Calle 1", sector: "Centro" };
    assert.equal(clienteSchema.parse(base).empresa, null);
    assert.equal(clienteSchema.parse({ ...base, empresa: "" }).empresa, null);
    assert.equal(clienteSchema.parse({ ...base, empresa: "   " }).empresa, null);
    assert.equal(clienteSchema.parse({ ...base, empresa: null }).empresa, null);
    assert.equal(clienteSchema.parse({ ...base, empresa: "  Almacenes Éxito " }).empresa, "Almacenes Éxito");
  });
  it("empresa: máximo 120 caracteres", () => {
    const base = { identificacion: "12345", nombre: "Ana", telefono: "3001234567", direccion: "Calle 1", sector: "Centro" };
    assert.equal(clienteSchema.safeParse({ ...base, empresa: "x".repeat(120) }).success, true);
    assert.equal(mensajes({ ...base, empresa: "x".repeat(121) }).empresa, "El nombre de la empresa es demasiado largo.");
  });
});

describe("clienteFacturaSchema (datos del cliente opcionales en la factura)", () => {
  const vacio = { identificacion: "", nombre: "", telefono: "", direccion: "", sector: "", empresa: "" };
  it("todo vacío es válido: cada dato queda en null (factura a «Consumidor final»)", () => {
    const r = clienteFacturaSchema.parse(vacio);
    assert.deepEqual(r, { identificacion: null, nombre: null, telefono: null, direccion: null, sector: null, empresa: null });
  });
  it("acepta el objeto sin campos o con solo espacios", () => {
    assert.equal(clienteFacturaSchema.parse({}).nombre, null);
    assert.equal(clienteFacturaSchema.parse({ ...vacio, nombre: "   ", telefono: "  " }).telefono, null);
  });
  it("solo nombre y teléfono (sin cédula)", () => {
    const r = clienteFacturaSchema.parse({ ...vacio, nombre: " Ana ", telefono: "300 123 4567" });
    assert.equal(r.nombre, "Ana");
    assert.equal(r.telefono, "300 123 4567");
    assert.equal(r.identificacion, null);
  });
  it("la cédula escrita se valida y se guarda solo con dígitos", () => {
    assert.equal(clienteFacturaSchema.parse({ ...vacio, identificacion: "1.080.044.910" }).identificacion, "1080044910");
    const r = clienteFacturaSchema.safeParse({ ...vacio, identificacion: "123" });
    assert.equal(r.success, false);
    assert.equal(r.error!.issues[0].message, "La cédula debe tener solo números (entre 5 y 15 dígitos).");
  });
  it("un celular mal escrito sí muestra error", () => {
    const r = clienteFacturaSchema.safeParse({ ...vacio, telefono: "12" });
    assert.equal(r.success, false);
    assert.equal(r.error!.issues[0].message, "Escribe un número de celular válido (7 a 15 dígitos).");
  });
  it("respeta los largos máximos", () => {
    const r = clienteFacturaSchema.safeParse({ ...vacio, direccion: "x".repeat(161) });
    assert.equal(r.error!.issues[0].message, "La dirección de residencia es demasiado larga.");
  });
});
