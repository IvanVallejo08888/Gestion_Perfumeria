/**
 * ============================================================
 *  CONTACTO DE LOS PROGRAMADORES  (Ajustes → Quejas e inquietudes)
 * ============================================================
 *  ESTE ES EL ÚNICO LUGAR DONDE SE ESCRIBEN LOS DATOS A MANO.
 *
 *  Para cada programador completa:
 *   - nombre:   como quieres que lo vea el usuario ("Gabriel", "Iván"…).
 *   - whatsapp: celular colombiano, con o sin el 57. Ejemplo: "3001234567" o "573001234567".
 *   - correo:   correo electrónico. Ejemplo: "programador@correo.com".
 *
 *  Puedes agregar o quitar programadores copiando/borrando un bloque { … }.
 *  Un dato que falte o no sea válido (por ejemplo, el «PENDIENTE» de abajo) deshabilita
 *  su botón y la pantalla avisa que aún no está configurado.
 *
 *  Después de guardar el archivo, hay que volver a compilar/desplegar la aplicación
 *  (npm run build) para que el cambio llegue a los usuarios.
 * ============================================================
 */

export interface Programador {
  nombre: string;
  whatsapp: string;
  correo: string;
}

export const PROGRAMADORES: readonly Programador[] = [
  { nombre: "PROGRAMADOR 1 (escribe el nombre)", whatsapp: "PENDIENTE", correo: "PENDIENTE" },
  { nombre: "PROGRAMADOR 2 (escribe el nombre)", whatsapp: "PENDIENTE", correo: "PENDIENTE" },
];
