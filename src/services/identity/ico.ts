/**
 * Archivo .ico con las imágenes en PNG (Windows Vista y posteriores): el icono de los
 * accesos directos y del instalador. Sin dependencias de Node ni del DOM.
 */

export const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256] as const;

export interface IcoImage {
  /** Lado en píxeles (las imágenes son cuadradas). */
  size: number;
  png: Uint8Array;
}

export function buildIco(images: readonly IcoImage[]): Uint8Array {
  if (images.length === 0) throw new Error('Un .ico necesita al menos una imagen');
  const headerLength = 6 + images.length * 16;
  const total = images.reduce((sum, image) => sum + image.png.length, headerLength);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint16(0, 0, true); // reservado
  view.setUint16(2, 1, true); // tipo: icono
  view.setUint16(4, images.length, true);
  let offset = headerLength;
  images.forEach(({ size, png }, index) => {
    if (!Number.isInteger(size) || size < 1 || size > 256) throw new Error(`Tamaño de icono no válido: ${size}`);
    const entry = 6 + index * 16;
    view.setUint8(entry, size >= 256 ? 0 : size); // 0 = 256
    view.setUint8(entry + 1, size >= 256 ? 0 : size);
    view.setUint16(entry + 4, 1, true); // planos
    view.setUint16(entry + 6, 32, true); // bits por píxel
    view.setUint32(entry + 8, png.length, true);
    view.setUint32(entry + 12, offset, true);
    out.set(png, offset);
    offset += png.length;
  });
  return out;
}
