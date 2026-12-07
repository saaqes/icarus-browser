/**
 * Identidad visible de la aplicación: el nombre y el icono que ve el usuario.
 *
 * Es aparte del nombre interno del proyecto, que no cambia nunca: «icarus-browser» (paquete),
 * «io.github.saaqes.icarusbrowser» (identificador en Windows, macOS, Android e iPhone) e
 * «ICARUS Browser» como nombre del ejecutable y de la carpeta de datos. De ellos dependen las
 * actualizaciones, la clave con la que Chromium cifra las cookies y las contraseñas, y dónde
 * están los perfiles y el historial: por eso la identidad visible nunca los toca.
 *
 * Lógica pura (sin DOM ni Node): la usan la interfaz, el proceso principal de Electron y el
 * script de compilación (scripts/identity.mjs, a través de dist-electron).
 */

/** Nombre visible original (y nombre interno de la aplicación de escritorio). */
export const ORIGINAL_APP_NAME = 'ICARUS Browser';
export const IDENTITY_NAME_MAX = 40;
/** Icono personalizado: PNG cuadrado de este tamaño (el que piden iPhone y macOS). */
export const IDENTITY_ICON_SIZE = 1024;
/** Límite del icono guardado como data URL (un PNG de 1024 px rara vez pasa de 2 MB). */
export const IDENTITY_ICON_MAX_LENGTH = 6 * 1024 * 1024;

export type IdentityNameError = 'required' | 'too-long' | 'invalid-characters' | 'reserved' | 'other-browser';

export type IdentityNameResult = { ok: true; name: string } | { ok: false; reason: IdentityNameError };

/**
 * Nombres de otros navegadores y de sus fabricantes. ICARUS no se presenta como otro
 * navegador: el nombre visible aparece en la barra de tareas, en el menú Inicio, en el
 * Dock y bajo el icono del móvil, donde se confundiría con el original.
 */
const OTHER_BROWSERS = [
  'google',
  'chrome',
  'chromium',
  'microsoft',
  'edge',
  'firefox',
  'mozilla',
  'safari',
  'opera',
  'brave',
  'vivaldi',
  'internet explorer',
  'duckduckgo',
  'tor browser',
  'samsung internet',
  'yandex',
];

/** Nombres que Windows reserva para dispositivos: no pueden ser nombre de archivo (accesos directos). */
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;

/**
 * Caracteres que no pueden ir en el nombre de un acceso directo de Windows (`\ / : * ? " < > |`),
 * de control, y `$`, `{`, `}` y el acento grave, que el instalador y electron-builder
 * interpretarían como variables.
 */
// eslint-disable-next-line no-control-regex
const FORBIDDEN = /[\u0000-\u001f\u007f\\/:*?"<>|$`{}]/;

/** Minúsculas sin tildes, para comparar con la lista de otros navegadores. */
function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function normalizeIdentityName(raw: string): string {
  return raw.normalize('NFC').replace(/\s+/g, ' ').trim();
}

export function validateIdentityName(raw: string): IdentityNameResult {
  const name = normalizeIdentityName(raw);
  if (!name) return { ok: false, reason: 'required' };
  if ([...name].length > IDENTITY_NAME_MAX) return { ok: false, reason: 'too-long' };
  if (FORBIDDEN.test(name) || name.endsWith('.') || name.startsWith('.')) return { ok: false, reason: 'invalid-characters' };
  if (WINDOWS_RESERVED.test(name)) return { ok: false, reason: 'reserved' };
  const words = ` ${fold(name).replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  if (OTHER_BROWSERS.some((brand) => words.includes(` ${brand} `))) return { ok: false, reason: 'other-browser' };
  return { ok: true, name };
}

const PNG_DATA_URL = /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/;

/** ¿Es un PNG en data URL de un tamaño razonable? (No comprueba que se pueda decodificar.) */
export function isIdentityIconDataUrl(value: unknown): value is string {
  return typeof value === 'string' && value.length <= IDENTITY_ICON_MAX_LENGTH && PNG_DATA_URL.test(value);
}

/* ------------------------- Archivo para la compilación ------------------------- */

/**
 * Archivo que exporta la aplicación («icarus-identidad.json») y que lee el script de
 * compilación para aplicar la identidad a instaladores, accesos directos y apps móviles.
 */
export const IDENTITY_FILE_FORMAT = 'icarus-identity';
export const IDENTITY_FILE_VERSION = 1;

export interface IdentityFile {
  format: typeof IDENTITY_FILE_FORMAT;
  version: typeof IDENTITY_FILE_VERSION;
  exportedAt: string;
  /** null = el nombre original. */
  name: string | null;
  /** PNG en data URL; null = el icono original. */
  icon: string | null;
}

export function createIdentityFile(identity: { name: string | null; icon: string | null }, now: Date): IdentityFile {
  return { format: IDENTITY_FILE_FORMAT, version: IDENTITY_FILE_VERSION, exportedAt: now.toISOString(), name: identity.name, icon: identity.icon };
}

export type IdentityFileError = 'invalid-json' | 'wrong-format' | 'newer-version' | 'invalid-name' | 'invalid-icon' | 'empty';

export type ParsedIdentityFile = { ok: true; name: string | null; icon: string | null } | { ok: false; reason: IdentityFileError; detail?: IdentityNameError };

export function parseIdentityFile(text: string): ParsedIdentityFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'invalid-json' };
  }
  if (!raw || typeof raw !== 'object' || (raw as { format?: unknown }).format !== IDENTITY_FILE_FORMAT) return { ok: false, reason: 'wrong-format' };
  const record = raw as Record<string, unknown>;
  if (typeof record.version !== 'number' || record.version > IDENTITY_FILE_VERSION) return { ok: false, reason: 'newer-version' };
  let name: string | null = null;
  if (record.name !== null && record.name !== undefined) {
    if (typeof record.name !== 'string') return { ok: false, reason: 'invalid-name', detail: 'required' };
    const result = validateIdentityName(record.name);
    if (!result.ok) return { ok: false, reason: 'invalid-name', detail: result.reason };
    name = result.name;
  }
  let icon: string | null = null;
  if (record.icon !== null && record.icon !== undefined) {
    if (!isIdentityIconDataUrl(record.icon)) return { ok: false, reason: 'invalid-icon' };
    icon = record.icon;
  }
  if (name === null && icon === null) return { ok: false, reason: 'empty' };
  return { ok: true, name, icon };
}
