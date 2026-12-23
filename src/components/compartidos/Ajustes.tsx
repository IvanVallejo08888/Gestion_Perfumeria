/**
 * Pantalla "Ajustes" (vendedor y administrador): lo que cada usuario puede personalizar o consultar.
 *  1. Apariencia: tamaño de letra (barra deslizante) y tema claro / oscuro / según el dispositivo.
 *  2. Quejas e inquietudes: arma un mensaje para el desarrollador por WhatsApp o correo (no se guarda nada).
 *  3. Cuenta: cambiar contraseña y cerrar sesión.
 *  4. Manual de usuario: botón que despliega una pestaña por sección (ver ManualUsuario.tsx).
 * Las preferencias se guardan en este dispositivo (ver hooks/usePreferencias.ts).
 */
"use client";

import { useId, useState, type ReactNode } from "react";
import { CambiarMiPassword } from "@/components/compartidos/CambiarMiPassword";
import { ManualUsuario } from "@/components/compartidos/ManualUsuario";
import { Boton } from "@/components/ui/Boton";
import { AreaTexto, Selector } from "@/components/ui/Campo";
import { GrupoOpciones } from "@/components/ui/GrupoOpciones";
import { Confirmar } from "@/components/ui/Modal";
import { EncabezadoPagina, Mensaje, Tarjeta } from "@/components/ui/Basicos";
import { NIVELES_TEXTO, useTamanoTexto, useTema, type PreferenciaTema } from "@/hooks/usePreferencias";
import { cerrarSesion } from "@/lib/cerrar-sesion";
import { PROGRAMADORES, type Programador } from "@/lib/contacto-soporte";
import { asuntoSoporte, enlaceCorreoSoporte, enlaceWhatsAppSoporte, mensajeSoporte } from "@/lib/soporte";
import { PANTALLAS_QUEJA, quejaSchema, TIPOS_QUEJA, type Queja } from "@/lib/validaciones";

interface UsuarioAjustes {
  nombre: string;
  rol: "ADMIN" | "VENDEDOR";
  localNombre: string | null;
}

const OPCIONES_TEMA: { valor: PreferenciaTema; texto: string }[] = [
  { valor: "claro", texto: "Claro" },
  { valor: "oscuro", texto: "Oscuro" },
  { valor: "sistema", texto: "Según el dispositivo" },
];

export function Ajustes({ usuario }: { usuario: UsuarioAjustes }) {
  return (
    <>
      <EncabezadoPagina titulo="Ajustes" descripcion="Personaliza cómo se ve la aplicación, consulta el manual y escríbenos si algo falla." />
      <div className="max-w-3xl space-y-10">
        <Seccion titulo="Apariencia">
          <Apariencia />
        </Seccion>
        <Seccion titulo="Quejas e inquietudes">
          <FormularioQueja usuario={usuario} />
        </Seccion>
        <Seccion titulo="Cuenta">
          <Cuenta />
        </Seccion>
        <Seccion titulo="Manual de usuario">
          <ManualUsuario rol={usuario.rol} />
        </Seccion>
      </div>
    </>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-3 text-2xl text-acento">
        {titulo}
      </h2>
      {children}
    </section>
  );
}

/* ---------------------------------- 1. Apariencia ---------------------------------- */

function Apariencia() {
  const { nivel, cambiar } = useTamanoTexto();
  const tema = useTema();
  const idBarra = useId();
  const indice = Math.max(0, NIVELES_TEXTO.findIndex((n) => n.valor === nivel));
  const etiquetaNivel = NIVELES_TEXTO[indice].etiqueta;

  return (
    <Tarjeta className="space-y-8">
      <div>
        <label htmlFor={idBarra} className="block text-lg font-bold text-texto">
          Tamaño de letra: <span className="text-acento">{etiquetaNivel}</span>
        </label>
        <p className="text-base text-texto-suave">Mueve la barra o usa las flechas del teclado. El cambio se aplica a toda la aplicación.</p>
        <input
          id={idBarra}
          type="range"
          min={0}
          max={NIVELES_TEXTO.length - 1}
          step={1}
          value={indice}
          onChange={(e) => cambiar(NIVELES_TEXTO[Number(e.target.value)].valor)}
          aria-valuetext={etiquetaNivel}
          className="mt-3 block h-12 w-full cursor-pointer accent-marca-700"
        />
        {/* Marcas de cada paso (la barra ya anuncia el nivel a lectores de pantalla) */}
        <div className="flex justify-between text-base text-texto-suave" aria-hidden="true">
          {NIVELES_TEXTO.map((n) => (
            <span key={n.valor} className={n.valor === nivel ? "font-bold text-acento" : ""}>
              {n.etiqueta}
            </span>
          ))}
        </div>
        <p className="mt-4 rounded-xl border-2 border-dashed border-linea-fuerte bg-superficie p-4 text-texto">
          <span className="font-bold">Así se verá la letra:</span> Factura N° 000123 · Agua de Rosa x2 — $ 100.000
        </p>
      </div>

      <div>
        <p className="mb-1 text-lg font-bold text-texto" id={`${idBarra}-tema`}>
          Tema
        </p>
        <p className="mb-3 text-base text-texto-suave">«Según el dispositivo» cambia solo cuando tu celular o computador pasa a modo oscuro.</p>
        <GrupoOpciones etiqueta="Tema de la aplicación" opciones={OPCIONES_TEMA} valor={tema.preferencia} onCambio={tema.cambiar} />
      </div>
    </Tarjeta>
  );
}

/* ---------------------------- 2. Quejas e inquietudes ---------------------------- */

type Errores = Partial<Record<keyof Queja, string>>;

const tieneWhatsApp = (p: Programador) => enlaceWhatsAppSoporte(p.whatsapp, "") !== null;
const tieneCorreo = (p: Programador) => enlaceCorreoSoporte(p.correo, "", "") !== null;

function FormularioQueja({ usuario }: { usuario: UsuarioAjustes }) {
  const [tipo, setTipo] = useState<Queja["tipo"]>("ERROR");
  const [pantalla, setPantalla] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [errores, setErrores] = useState<Errores>({});

  // Los datos de los programadores se escriben en src/lib/contacto-soporte.ts.
  // Si un dato falta o no es válido, su botón queda deshabilitado y se avisa (en vez de fallar al tocarlo).
  const hayAlgunContacto = PROGRAMADORES.some((p) => tieneWhatsApp(p) || tieneCorreo(p));

  /** Valida y devuelve la queja lista, o null (y muestra los errores). */
  function validar(): Queja | null {
    const resultado = quejaSchema.safeParse({ tipo, pantalla, descripcion });
    if (resultado.success) {
      setErrores({});
      return resultado.data;
    }
    const nuevos: Errores = {};
    for (const problema of resultado.error.issues) {
      const campo = problema.path[0] as keyof Queja;
      nuevos[campo] ??= problema.message;
    }
    setErrores(nuevos);
    return null;
  }

  function mensaje(queja: Queja) {
    return mensajeSoporte(queja, {
      nombre: usuario.nombre,
      rol: usuario.rol,
      local: usuario.localNombre,
      fecha: new Date(),
      agente: navigator.userAgent,
      ancho: window.innerWidth,
      alto: window.innerHeight,
    });
  }

  function enviarWhatsApp(programador: Programador) {
    const queja = validar();
    const enlace = queja && enlaceWhatsAppSoporte(programador.whatsapp, mensaje(queja));
    if (enlace) window.open(enlace, "_blank", "noopener");
  }

  function enviarCorreo(programador: Programador) {
    const queja = validar();
    const enlace = queja && enlaceCorreoSoporte(programador.correo, asuntoSoporte(queja), mensaje(queja));
    if (enlace) window.location.href = enlace;
  }

  return (
    <Tarjeta>
      <form onSubmit={(e) => e.preventDefault()} className="space-y-5" noValidate>
        <p className="text-lg text-texto-suave">
          Cuéntanos qué pasó. Al enviar, se agregan solos tu nombre, tu local, la fecha, el navegador y el tamaño de la pantalla, para
          encontrar el problema más rápido.
        </p>

        <div>
          <p className="mb-1.5 text-lg font-bold text-texto">¿Qué nos quieres contar?</p>
          <GrupoOpciones etiqueta="Tipo de mensaje" opciones={TIPOS_QUEJA} valor={tipo} onCambio={setTipo} />
        </div>

        <Selector
          etiqueta="¿En qué pantalla pasó?"
          obligatorio
          value={pantalla}
          onChange={(e) => setPantalla(e.target.value)}
          error={errores.pantalla}
        >
          <option value="">Elige una pantalla</option>
          {PANTALLAS_QUEJA.filter((p) => usuario.rol === "ADMIN" || !("soloAdmin" in p)).map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </Selector>

        <AreaTexto
          etiqueta="Descripción"
          obligatorio
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          error={errores.descripcion}
          ayuda="Mínimo 10 caracteres. Por ejemplo: «Al guardar la factura sale un error y no se descuenta el stock»."
          maxLength={1000}
        />

        <div>
          <p className="mb-1 text-lg font-bold text-texto">Contacto de los programadores</p>
          <p className="mb-3 text-base text-texto-suave">Escribe tu mensaje arriba y elige a quién enviarlo.</p>
          {!hayAlgunContacto && (
            <div className="mb-3">
              <Mensaje tono="alerta">
                Aún no están configurados los datos de contacto de los programadores. Pídele al administrador que los agregue.
              </Mensaje>
            </div>
          )}
          <ul className="space-y-3">
            {PROGRAMADORES.map((p, i) => (
              <li key={i} className="rounded-xl border-2 border-linea bg-superficie p-4">
                <p className="text-lg font-bold text-texto">{p.nombre}</p>
                <dl className="mb-3 mt-1 space-y-0.5 text-lg text-texto-suave">
                  <div>
                    <dt className="inline font-bold">WhatsApp: </dt>
                    <dd className="inline break-all">{tieneWhatsApp(p) ? p.whatsapp : "Sin configurar"}</dd>
                  </div>
                  <div>
                    <dt className="inline font-bold">Correo: </dt>
                    <dd className="inline break-all">{tieneCorreo(p) ? p.correo : "Sin configurar"}</dd>
                  </div>
                </dl>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Boton variante="exito" icono="mensaje" onClick={() => enviarWhatsApp(p)} disabled={!tieneWhatsApp(p)}>
                    Enviar por WhatsApp
                  </Boton>
                  <Boton variante="secundario" icono="compartir" onClick={() => enviarCorreo(p)} disabled={!tieneCorreo(p)}>
                    Enviar por correo
                  </Boton>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </form>
    </Tarjeta>
  );
}

/* ------------------------------------- 3. Cuenta ------------------------------------- */

function Cuenta() {
  const [confirmar, setConfirmar] = useState(false);
  const [saliendo, setSaliendo] = useState(false);

  return (
    <div className="space-y-4">
      <CambiarMiPassword comoSeccion />
      <Tarjeta className="max-w-2xl">
        <h3 className="mb-2 text-xl font-bold text-texto">Cerrar sesión</h3>
        <p className="mb-4 text-lg text-texto-suave">Sal de tu cuenta en este dispositivo. La factura sin terminar se borra.</p>
        <Boton variante="peligro" icono="salir" onClick={() => setConfirmar(true)}>
          Cerrar sesión
        </Boton>
      </Tarjeta>
      <Confirmar
        abierto={confirmar}
        titulo="¿Cerrar sesión?"
        mensaje="Tendrás que escribir tu identificación y contraseña para volver a entrar."
        textoConfirmar="Cerrar sesión"
        textoCancelar="Seguir conectado"
        peligro
        cargando={saliendo}
        onCerrar={() => setConfirmar(false)}
        onConfirmar={() => {
          setSaliendo(true);
          void cerrarSesion();
        }}
      />
    </div>
  );
}
