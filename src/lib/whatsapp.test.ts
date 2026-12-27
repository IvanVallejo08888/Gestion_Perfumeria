/** Pruebas de los mensajes y enlaces de WhatsApp (factura y abono). Ejecutar con: npm test */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AbonoDetalle, FacturaDetalle } from "@/tipos";
import { resumenPagosCredito } from "./pagos-credito";
import { enlaceConTexto, enlaceWhatsApp, enlaceWhatsAppAbono, etiquetaAbono, mensajeAbono, mensajeFactura, numeroWhatsApp } from "./whatsapp";

const base: FacturaDetalle = {
  id: "f1",
  numero: 123,
  tipo: "NORMAL",
  estado: "COMPLETADA",
  clienteNombre: "Ana Ruiz",
  clienteIdentificacion: "1085123456",
  clienteTelefono: "300 123 4567",
  clienteDireccion: "Calle 18 #25-30, barrio Las Cuadras",
  clienteSector: "Centro",
  clienteEmpresa: null,
  vendedorNombre: "Luisa",
  total: 95000,
  saldo: 0,
  subtotal: 100000,
  adicional: 5000,
  descuento: 10000,
  medioPago: "MIXTO",
  valorEfectivo: 65000,
  valorTransferencia: 30000,
  notas: null,
  creadoEn: "2026-11-05T20:30:00.000Z",
  completadaEn: "2026-11-05T20:30:00.000Z",
  anulada: false,
  anuladaEn: null,
  anuladaPorNombre: null,
  motivoAnulacion: null,
  local: { nombre: "Perfumería Centro", direccion: null, telefono: null },
  items: [{ id: "i1", nombreProducto: "Agua de Rosa", precioUnitario: 50000, cantidad: 2, subtotal: 100000 }],
  cuotas: [],
  abonos: [],
  pagos: null,
};

/** Caso real: crédito de $ 140.000 de Ivan vallejo en Allure (con 2 cuotas guardadas internamente). */
const creditoNuevo: FacturaDetalle = {
  ...base,
  numero: 7,
  tipo: "CREDITO",
  estado: "PENDIENTE",
  clienteNombre: "Ivan vallejo",
  clienteTelefono: "3015999565",
  vendedorNombre: "Ivan Vallejo",
  subtotal: 140000,
  adicional: 0,
  descuento: 0,
  total: 140000,
  saldo: 140000,
  medioPago: null,
  valorEfectivo: 0,
  valorTransferencia: 0,
  creadoEn: "2026-11-20T07:00:00.000Z",
  completadaEn: null,
  local: { nombre: "Allure", direccion: null, telefono: null },
  items: [{ id: "i7", nombreProducto: "AFNAN 9 PM Elixir · 100 ml · Hombre", precioUnitario: 140000, cantidad: 1, subtotal: 140000 }],
  cuotas: [
    { id: "c1", numero: 1, fechaVencimiento: "2026-12-05T15:00:00.000Z", valor: 70000, valorPagado: 0, estado: "PENDIENTE", pagadaEn: null },
    { id: "c2", numero: 2, fechaVencimiento: "2027-01-05T15:00:00.000Z", valor: 70000, valorPagado: 0, estado: "PENDIENTE", pagadaEn: null },
  ],
  abonos: [],
  pagos: resumenPagosCredito({ total: 140000, completadaEn: null }, []),
};

/** Abono de prueba: «n» es el orden (minutos después de las 7:00 UTC del 20 de noviembre). */
function abonoDetalle(valor: number, n = 1, extra: Partial<AbonoDetalle> = {}): AbonoDetalle {
  const creadoEn = new Date(Date.UTC(2026, 10, 20, 7, n)).toISOString();
  return { id: `a${n}`, valor, medioPago: "EFECTIVO", valorEfectivo: valor, valorTransferencia: 0, nota: null, creadoEn, anulado: false, recibidoPor: "Ivan Vallejo", ...extra };
}

/** Arma el crédito como lo devuelve el servidor: los abonos y su resumen (pagos) con la misma función. */
function conAbonos(abonos: AbonoDetalle[], extra: Partial<FacturaDetalle> = {}): FacturaDetalle {
  const f = { ...creditoNuevo, ...extra, abonos };
  const pagos = resumenPagosCredito({ total: f.total, completadaEn: f.completadaEn }, abonos);
  return { ...f, pagos, saldo: pagos.saldoPendiente, estado: pagos.pagadoCompletamente ? "COMPLETADA" : "PENDIENTE" };
}

/** «Hoy» para las pruebas: el mismo día de los abonos (hora de Colombia). */
const HOY = new Date("2026-11-20T15:00:00.000Z");

/** Ningún texto que recibe el cliente debe hablar de cuotas. */
function sinCuotas(texto: string) {
  assert.ok(!/cuota/i.test(texto), `No debe incluir «Cuota»:\n${texto}`);
}

describe("numeroWhatsApp", () => {
  it("antepone 57 a un celular de 10 dígitos que empieza por 3", () => {
    assert.equal(numeroWhatsApp("3001234567"), "573001234567");
  });
  it("quita espacios, guiones y signos", () => {
    assert.equal(numeroWhatsApp("300-123 4567"), "573001234567");
    assert.equal(numeroWhatsApp("(300) 123.4567"), "573001234567");
  });
  it("respeta el número que ya trae el indicativo", () => {
    assert.equal(numeroWhatsApp("+57 300 123 4567"), "573001234567");
  });
  it("rechaza teléfonos que no son celulares válidos", () => {
    assert.equal(numeroWhatsApp("7234567"), null);
    assert.equal(numeroWhatsApp("6012345678"), null);
    assert.equal(numeroWhatsApp("30012345"), null);
    assert.equal(numeroWhatsApp(""), null);
  });
});

describe("mensajeFactura", () => {
  it("factura ANTIGUA con adicional aparte: sin la línea «Costo adicional», subtotal con el adicional y total igual", () => {
    // base: subtotal 100.000 + adicional 5.000 − descuento 10.000 = 95.000 (guardada antes del reparto)
    const lineas = mensajeFactura(base).split("\n");
    assert.equal(lineas[0], "¡Hola Ana Ruiz! Gracias por tu compra en Perfumería Centro 💜");
    assert.match(lineas[1], /^Factura N° 000123 · 5 (de )?nov (de )?2026/);
    assert.equal(lineas[2], "———");
    assert.equal(lineas[3], "• Agua de Rosa x2 — $ 100.000");
    assert.equal(lineas[4], "———");
    assert.equal(lineas[5], "Subtotal: $ 105.000");
    assert.equal(lineas[6], "Descuento: − $ 10.000");
    assert.equal(lineas[7], "*TOTAL: $ 95.000*");
    assert.equal(lineas[8], "Pago: Mixto (efectivo $ 65.000 + transferencia $ 30.000)");
    assert.deepEqual(lineas.slice(9), ["", "¡Gracias por tu compra! 💜 Te esperamos pronto en Perfumería Centro.", "Atendido por Luisa."]);
    sinCuotas(mensajeFactura(base));
  });

  it("factura NUEVA con el adicional repartido: precios finales y TOTAL, sin la palabra «adicional»", () => {
    // $ 40.000 + $ 30.000 con $ 10.000 de adicional → $ 45.000 y $ 35.000, TOTAL $ 80.000
    const nueva: FacturaDetalle = {
      ...base,
      subtotal: 70000,
      adicional: 10000,
      descuento: 0,
      total: 80000,
      medioPago: "EFECTIVO",
      valorEfectivo: 80000,
      valorTransferencia: 0,
      items: [
        { id: "a", nombreProducto: "Perfume A", precioUnitario: 45000, cantidad: 1, subtotal: 45000 },
        { id: "b", nombreProducto: "Perfume B", precioUnitario: 35000, cantidad: 1, subtotal: 35000 },
      ],
    };
    const texto = mensajeFactura(nueva);
    assert.ok(texto.includes("• Perfume A x1 — $ 45.000"));
    assert.ok(texto.includes("• Perfume B x1 — $ 35.000"));
    assert.ok(texto.includes("Subtotal: $ 80.000"));
    assert.ok(texto.includes("*TOTAL: $ 80.000*"));
    assert.ok(!/adicional/i.test(texto));
  });

  it("omite el descuento si no aplica", () => {
    const texto = mensajeFactura({ ...base, adicional: 0, descuento: 0, medioPago: "EFECTIVO" });
    assert.ok(!texto.includes("Costo adicional"));
    assert.ok(!texto.includes("Descuento"));
    assert.ok(texto.includes("Pago: Efectivo"));
  });

  it("no deja espacios especiales en el texto", () => {
    assert.ok(!/[  ]/.test(mensajeFactura(base)));
    assert.ok(!/[  ]/.test(mensajeFactura(creditoNuevo)));
  });

  it("crédito sin abonos: formato completo, sin cuotas ni total abonado", () => {
    const lineas = mensajeFactura(creditoNuevo).split("\n");
    assert.equal(lineas[0], "¡Hola Ivan vallejo! Gracias por tu compra en Allure 💜");
    assert.match(lineas[1], /^Factura N° 000007 · 20 (de )?nov (de )?2026/);
    assert.deepEqual(lineas.slice(2), [
      "———",
      "• AFNAN 9 PM Elixir · 100 ml · Hombre x1 — $ 140.000",
      "———",
      "Subtotal: $ 140.000",
      "*TOTAL: $ 140.000*",
      "Pago: Crédito",
      "*Saldo pendiente: $ 140.000*",
      "",
      "¡Gracias por tu compra! 💜 Te esperamos pronto en Allure.",
      "Atendido por Ivan Vallejo.",
    ]);
    sinCuotas(mensajeFactura(creditoNuevo));
  });

  it("crédito con 1 abono: total abonado y saldo de hoy", () => {
    const texto = mensajeFactura(conAbonos([abonoDetalle(10000)]));
    assert.ok(texto.includes("Pago: Crédito\nTotal abonado: $ 10.000\n*Saldo pendiente: $ 130.000*"));
    sinCuotas(texto);
  });

  it("crédito con varios abonos: suma todos", () => {
    const texto = mensajeFactura(conAbonos([abonoDetalle(10000, 1), abonoDetalle(10000, 2), abonoDetalle(5000, 3)]));
    assert.ok(texto.includes("Total abonado: $ 25.000\n*Saldo pendiente: $ 115.000*"));
  });

  it("un abono anulado no cuenta", () => {
    const texto = mensajeFactura(conAbonos([abonoDetalle(10000, 1), abonoDetalle(50000, 2, { anulado: true })]));
    assert.ok(texto.includes("Total abonado: $ 10.000\n*Saldo pendiente: $ 130.000*"));
  });

  it("NO usa el saldo guardado: aunque venga desfasado, manda lo calculado con los abonos", () => {
    const texto = mensajeFactura({ ...conAbonos([abonoDetalle(10000)]), saldo: 140000 });
    assert.ok(texto.includes("*Saldo pendiente: $ 130.000*"));
  });

  it("crédito pagado: fecha de pago en lugar del saldo", () => {
    const texto = mensajeFactura(conAbonos([abonoDetalle(10000, 1), abonoDetalle(130000, 2)], { completadaEn: "2026-11-21T15:00:00.000Z" }));
    assert.ok(texto.includes("Pago: Crédito\nTotal abonado: $ 140.000\n✔ *Crédito pagado el 21/11/2026*"));
    assert.ok(!texto.includes("Saldo pendiente"));
    sinCuotas(texto);
  });
});

describe("enlaceWhatsApp", () => {
  it("usa el número 57 y el texto codificado", () => {
    const enlace = enlaceWhatsApp(base)!;
    assert.ok(enlace.startsWith("https://wa.me/573001234567?text="));
    assert.equal(decodeURIComponent(enlace.split("?text=")[1]), mensajeFactura(base));
  });
  it("devuelve null si el teléfono no es válido", () => {
    assert.equal(enlaceWhatsApp({ ...base, clienteTelefono: "7234567" }), null);
  });
});

describe("mensajeAbono", () => {
  it("primer abono de $ 10.000: abono de hoy, total abonado y saldo faltante", () => {
    const texto = mensajeAbono(conAbonos([abonoDetalle(10000)]), "a1", HOY)!;
    const lineas = texto.split("\n");
    assert.equal(lineas[0], "¡Hola Ivan vallejo! Recibimos tu abono en Allure 💜");
    assert.equal(lineas[1], "Factura N° 000007");
    assert.equal(lineas[2], "———");
    assert.match(lineas[3], /^Abono de hoy: \*\$ 10\.000\* · 20 (de )?nov (de )?2026.* · Efectivo$/);
    assert.deepEqual(lineas.slice(4), [
      "Total abonado: $ 10.000 de $ 140.000",
      "*Saldo faltante: $ 130.000*",
      "",
      "¡Gracias por tu abono! 🙌",
      "Atendido por Ivan Vallejo.",
    ]);
    sinCuotas(texto);
    // Ni espacio duro (U+00A0) ni espacio fino (U+202F), que Intl pone en "$ 10.000" y "a. m."
    assert.ok(!/[  ]/.test(texto));
  });

  it("segundo abono: total abonado $ 20.000 y saldo $ 120.000", () => {
    const texto = mensajeAbono(conAbonos([abonoDetalle(10000, 1), abonoDetalle(10000, 2)]), "a2", HOY)!;
    assert.ok(texto.includes("Total abonado: $ 20.000 de $ 140.000\n*Saldo faltante: $ 120.000*"));
  });

  it("un abono antiguo muestra los valores de ESE momento, no los de hoy", () => {
    const texto = mensajeAbono(conAbonos([abonoDetalle(10000, 1), abonoDetalle(10000, 2)]), "a1", HOY)!;
    assert.ok(texto.includes("Total abonado: $ 10.000 de $ 140.000\n*Saldo faltante: $ 130.000*"));
  });

  it("abono que completa el crédito: felicita y no muestra saldo", () => {
    const texto = mensajeAbono(conAbonos([abonoDetalle(10000, 1), abonoDetalle(10000, 2), abonoDetalle(120000, 3)]), "a3", HOY)!;
    const lineas = texto.split("\n");
    assert.match(lineas[3], /^Abono de hoy: \*\$ 120\.000\*/);
    assert.deepEqual(lineas.slice(4), [
      "",
      "🎉 *¡Tu crédito quedó pagado por completo!* Total pagado: $ 140.000 — ¡Gracias por tu confianza!",
      "Atendido por Ivan Vallejo.",
    ]);
    assert.ok(!texto.includes("Saldo"));
    sinCuotas(texto);
  });

  it("abono mixto: muestra efectivo y transferencia", () => {
    const texto = mensajeAbono(conAbonos([abonoDetalle(10000, 1, { medioPago: "MIXTO", valorEfectivo: 4000, valorTransferencia: 6000 })]), "a1", HOY)!;
    assert.ok(texto.includes("· Mixto (efectivo $ 4.000 + transferencia $ 6.000)"));
  });

  it("si no se sabe quién lo recibió, firma el vendedor de la factura", () => {
    const texto = mensajeAbono(conAbonos([abonoDetalle(10000, 1, { recibidoPor: null })], { vendedorNombre: "Luisa" }), "a1", HOY)!;
    assert.ok(texto.endsWith("Atendido por Luisa."));
  });

  it("abono anulado o inexistente: sin mensaje", () => {
    assert.equal(mensajeAbono(conAbonos([abonoDetalle(10000, 1, { anulado: true })]), "a1", HOY), null);
    assert.equal(mensajeAbono(conAbonos([abonoDetalle(10000)]), "otro", HOY), null);
  });

  it("«Abono de hoy» solo el mismo día (hora de Colombia)", () => {
    assert.equal(etiquetaAbono("2026-11-20T07:01:00.000Z", HOY), "Abono de hoy");
    assert.equal(etiquetaAbono("2026-11-20T07:01:00.000Z", new Date("2026-11-25T15:00:00.000Z")), "Abono");
    // 11:30 p. m. del 19 en Colombia (04:30 UTC del 20) NO es «hoy» el 20
    assert.equal(etiquetaAbono("2026-11-20T04:30:00.000Z", HOY), "Abono");
  });
});

describe("enlaceWhatsAppAbono", () => {
  it("usa el mismo armado del número (57 + celular)", () => {
    const factura = conAbonos([abonoDetalle(10000)]);
    const enlace = enlaceWhatsAppAbono(factura, "a1", HOY)!;
    assert.ok(enlace.startsWith("https://wa.me/573015999565?text="));
    assert.equal(decodeURIComponent(enlace.split("?text=")[1]), mensajeAbono(factura, "a1", HOY));
  });
  it("null si el teléfono no es válido o el abono está anulado", () => {
    assert.equal(enlaceWhatsAppAbono(conAbonos([abonoDetalle(10000)], { clienteTelefono: "7234567" }), "a1", HOY), null);
    assert.equal(enlaceWhatsAppAbono(conAbonos([abonoDetalle(10000, 1, { anulado: true })]), "a1", HOY), null);
  });
});

describe("empresa del cliente", () => {
  const conEmpresa = (f: FacturaDetalle) => ({ ...f, clienteEmpresa: "Almacenes Éxito" });

  it("factura con empresa: «Empresa: X» en los datos del cliente, antes del detalle", () => {
    const lineas = mensajeFactura(conEmpresa(conAbonos([]))).split("\n");
    assert.match(lineas[1], /^Factura N° 000007/);
    assert.equal(lineas[2], "Empresa: Almacenes Éxito");
    assert.equal(lineas[3], "———");
    assert.ok(lineas.includes("*Saldo pendiente: $ 140.000*"));
  });

  it("abono con empresa: también lleva la línea", () => {
    const lineas = mensajeAbono(conEmpresa(conAbonos([abonoDetalle(10000)])), "a1", HOY)!.split("\n");
    assert.equal(lineas[1], "Factura N° 000007");
    assert.equal(lineas[2], "Empresa: Almacenes Éxito");
    assert.equal(lineas[3], "———");
  });

  it("sin empresa (null o factura antigua): no aparece ni la etiqueta", () => {
    assert.ok(!mensajeFactura(base).includes("Empresa"));
    assert.ok(!mensajeFactura(conAbonos([])).includes("Empresa"));
    assert.ok(!mensajeAbono(conAbonos([abonoDetalle(10000)]), "a1", HOY)!.includes("Empresa"));
  });
});

describe("cliente opcional («Consumidor final»)", () => {
  const sinCliente: FacturaDetalle = {
    ...base,
    clienteNombre: "Consumidor final",
    clienteIdentificacion: null,
    clienteTelefono: null,
    clienteDireccion: null,
    clienteSector: null,
  };
  it("saluda sin nombre y no escribe «Consumidor final» en el saludo", () => {
    const texto = mensajeFactura(sinCliente);
    assert.ok(texto.startsWith("¡Hola! Gracias por tu compra en Perfumería Centro"));
    assert.ok(!texto.includes("Hola Consumidor"));
  });
  it("sin teléfono no hay enlace, pero se puede armar con un número escrito en el momento", () => {
    assert.equal(enlaceWhatsApp(sinCliente), null);
    const enlace = enlaceConTexto("300 123 4567", mensajeFactura(sinCliente));
    assert.ok(enlace?.startsWith("https://wa.me/573001234567?text="));
    assert.equal(enlaceConTexto(null, "hola"), null);
  });
  it("crédito sin cliente: el abono también saluda sin nombre", () => {
    const credito = { ...creditoNuevo, clienteNombre: "Consumidor final", clienteTelefono: null };
    const conAbono = {
      ...credito,
      abonos: [{ id: "a1", valor: 10000, medioPago: "EFECTIVO" as const, valorEfectivo: 10000, valorTransferencia: 0, nota: null, creadoEn: "2026-11-21T15:00:00.000Z", anulado: false, recibidoPor: null }],
    };
    assert.ok(mensajeAbono(conAbono, "a1")?.startsWith("¡Hola! Recibimos tu abono"));
    assert.equal(enlaceWhatsAppAbono(conAbono, "a1"), null);
  });
});

describe("el costo adicional nunca aparece en los textos de WhatsApp", () => {
  const conAdicional = { adicional: 7000 };
  it("factura normal, crédito y abono: ninguno contiene la palabra «adicional»", () => {
    const textos = [
      mensajeFactura({ ...base, ...conAdicional }),
      mensajeFactura({ ...creditoNuevo, ...conAdicional }),
      mensajeFactura(conAbonos([abonoDetalle(10000)], conAdicional)),
      mensajeAbono(conAbonos([abonoDetalle(10000)], conAdicional), "a1", HOY) ?? "",
      mensajeAbono(conAbonos([abonoDetalle(140000)], conAdicional), "a1", HOY) ?? "",
    ];
    for (const t of textos) {
      assert.ok(t.length > 0);
      assert.ok(!/adicional/i.test(t), t);
    }
  });
});
