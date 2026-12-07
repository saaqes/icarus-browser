/**
 * Identidad personalizada de la aplicación (nombre e icono) que elige el usuario en
 * Apariencia. Se guarda aparte de las preferencias porque el icono ocupa cientos de KB.
 * Las reglas compartidas con el proceso principal y la compilación están en rules.ts.
 */

import type { DocumentSchema } from '../persistence/document';
import { STORAGE_KEYS } from '../persistence/keys';
import { isRecord } from '../persistence/validation';
import { IDENTITY_ICON_MAX_LENGTH, IDENTITY_ICON_SIZE, isIdentityIconDataUrl, validateIdentityName } from './rules';

export interface StoredIdentity {
  /** null = el nombre original (el del estilo o el de la compilación). */
  name: string | null;
  /** PNG cuadrado de 1024 px en data URL; null = el icono original. */
  icon: string | null;
  /** Nombre del archivo de origen del icono (solo informativo). */
  iconSource: string;
}

export const EMPTY_IDENTITY: StoredIdentity = { name: null, icon: null, iconSource: '' };

export const identitySchema: DocumentSchema<StoredIdentity> = {
  key: STORAGE_KEYS.identity,
  version: 1,
  defaults: () => EMPTY_IDENTITY,
  sanitize: (raw, issues) => {
    if (raw === null || raw === undefined) return EMPTY_IDENTITY;
    if (!isRecord(raw)) {
      issues.push('identity');
      return EMPTY_IDENTITY;
    }
    let name: string | null = null;
    if (typeof raw.name === 'string') {
      const result = validateIdentityName(raw.name);
      if (result.ok) name = result.name;
      else issues.push('identity.name');
    }
    let icon: string | null = null;
    if (raw.icon !== null && raw.icon !== undefined) {
      if (isIdentityIconDataUrl(raw.icon)) icon = raw.icon;
      else issues.push('identity.icon');
    }
    const iconSource = icon && typeof raw.iconSource === 'string' ? raw.iconSource.slice(0, 120) : '';
    return { name, icon, iconSource };
  },
};

export const ACCEPTED_ICON_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'] as const;
export const MAX_ICON_SOURCE_BYTES = 15 * 1024 * 1024;
/** Por debajo de este tamaño la imagen se vería borrosa en cualquier sitio. */
export const MIN_ICON_SOURCE_SIDE = 32;

export type PrepareIconError = 'type' | 'size' | 'decode' | 'too-small' | 'too-large';

export class PrepareIconFailure extends Error {
  readonly reason: PrepareIconError;
  constructor(reason: PrepareIconError) {
    super(reason);
    this.reason = reason;
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new PrepareIconFailure('decode'));
    image.src = url;
  });
}

/**
 * Convierte la imagen elegida en un PNG cuadrado de 1024 px: se ajusta entera (sin recortar ni
 * deformar), centrada y con fondo transparente. Es el tamaño que piden iPhone y macOS; los
 * demás (16–512 px) se obtienen reduciéndolo. Solo en navegador.
 */
export async function prepareIdentityIcon(file: File): Promise<{ dataUrl: string; source: string }> {
  if (!(ACCEPTED_ICON_TYPES as readonly string[]).includes(file.type)) throw new PrepareIconFailure('type');
  if (file.size > MAX_ICON_SOURCE_BYTES) throw new PrepareIconFailure('size');
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    // Un SVG sin tamaño propio se dibuja a 1024 px.
    const width = image.naturalWidth || IDENTITY_ICON_SIZE;
    const height = image.naturalHeight || IDENTITY_ICON_SIZE;
    if (Math.max(width, height) < MIN_ICON_SOURCE_SIDE) throw new PrepareIconFailure('too-small');
    const canvas = document.createElement('canvas');
    canvas.width = IDENTITY_ICON_SIZE;
    canvas.height = IDENTITY_ICON_SIZE;
    const context = canvas.getContext('2d');
    if (!context) throw new PrepareIconFailure('decode');
    const scale = IDENTITY_ICON_SIZE / Math.max(width, height);
    const drawWidth = Math.round(width * scale);
    const drawHeight = Math.round(height * scale);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, Math.round((IDENTITY_ICON_SIZE - drawWidth) / 2), Math.round((IDENTITY_ICON_SIZE - drawHeight) / 2), drawWidth, drawHeight);
    const dataUrl = canvas.toDataURL('image/png');
    if (dataUrl.length > IDENTITY_ICON_MAX_LENGTH) throw new PrepareIconFailure('too-large');
    if (!isIdentityIconDataUrl(dataUrl)) throw new PrepareIconFailure('decode');
    return { dataUrl, source: file.name.slice(0, 120) };
  } finally {
    URL.revokeObjectURL(url);
  }
}
