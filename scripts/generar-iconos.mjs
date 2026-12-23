/**
 * Genera los íconos PNG de la PWA (y el favicon, que usa icon-192.png) a partir de
 * scripts/assets/logo-allure.jpeg (el póster de «Perfumería Allure»). Uso: npm run iconos
 *
 * El póster es vertical y tiene texto; para un ícono se recorta un cuadrado centrado en el
 * frasco (sin el título ni el teléfono). Si cambias la imagen, ajusta RECORTE.
 *
 * - icon-*.png: ícono normal.
 * - icon-maskable-*.png: fondo negro de borde a borde y el frasco reducido, para que
 *   Android pueda recortarlo en círculo u otra forma sin cortarlo.
 *   (La zona segura es un círculo del 80 % del ancho.)
 * - apple-touch-icon.png: sin transparencia, porque iOS pinta de negro lo transparente.
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ORIGEN = path.join(RAIZ, "scripts", "assets", "logo-allure.jpeg");
const DESTINO = path.join(RAIZ, "public", "icons");

/** Cuadrado (en píxeles de la imagen original, 1045×1280) que encierra el frasco. */
const RECORTE = { left: 184, top: 332, width: 700, height: 700 };
/** Negro del fondo del póster, para el ícono maskable y el apple-touch-icon. */
const COLOR_FONDO = "#000000";
/** Proporción del ícono maskable que ocupa el dibujo */
const ESCALA_MASKABLE = 0.8;

/** Recorta el frasco y lo deja al tamaño pedido (cuadrado). */
const dibujar = (tamano) => sharp(ORIGEN).extract(RECORTE).resize(tamano, tamano);

async function iconoNormal(tamano, archivo) {
  await dibujar(tamano).png().toFile(path.join(DESTINO, archivo));
}

async function iconoSinTransparencia(tamano, archivo) {
  await dibujar(tamano).flatten({ background: COLOR_FONDO }).png().toFile(path.join(DESTINO, archivo));
}

async function iconoMaskable(tamano, archivo) {
  const interior = await dibujar(Math.round(tamano * ESCALA_MASKABLE)).png().toBuffer();
  await sharp({ create: { width: tamano, height: tamano, channels: 4, background: COLOR_FONDO } })
    .composite([{ input: interior, gravity: "center" }])
    .png()
    .toFile(path.join(DESTINO, archivo));
}

await mkdir(DESTINO, { recursive: true });
await Promise.all([
  iconoNormal(192, "icon-192.png"),
  iconoNormal(512, "icon-512.png"),
  iconoMaskable(192, "icon-maskable-192.png"),
  iconoMaskable(512, "icon-maskable-512.png"),
  iconoSinTransparencia(180, "apple-touch-icon.png"),
]);

console.log("Íconos generados en public/icons/");
