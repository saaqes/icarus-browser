/**
 * Identidad visible de la aplicación (nombre e icono). Tres capas, de menor a mayor prioridad:
 *
 * 1. El estilo (ICARUS, Esencial o Panorama): diseños propios de ICARUS (el mismo logotipo con
 *    los colores de cada estilo, en build/icons); nunca los logotipos ni los nombres de otros
 *    navegadores. Se usa si no hay identidad personalizada.
 * 2. La identidad de la compilación (branding/identity.json, aplicada con scripts/identity.mjs):
 *    el nombre y el icono con los que se compilaron el ejecutable, el instalador y los accesos
 *    directos. Si existe, sustituye a las variantes de los estilos.
 * 3. La identidad personalizada en Apariencia: nombre y/o icono elegidos por el usuario.
 *
 * Qué cambia al momento y qué no:
 * - Ventana (Windows y Linux) y Dock (macOS): el icono cambia al momento.
 * - Windows: también el icono de los accesos directos que creó el instalador (menú Inicio,
 *   escritorio y el anclado en la barra de tareas), solo si abren este mismo ejecutable. Su
 *   nombre no: lo pone el instalador (cambia en la siguiente compilación e instalación).
 * - El nombre visible lo pone la interfaz como título de la ventana; en macOS también el
 *   panel «Acerca de» y el menú de la aplicación. El nombre del Dock y de la barra de menús
 *   de macOS es el del paquete: cambia en la siguiente compilación.
 *
 * El nombre interno («ICARUS Browser»: ejecutable, carpeta de datos, desinstalador, clave de
 * las cookies) no cambia nunca, así que actualizar o cambiar la identidad no mueve ni borra
 * perfiles, historial ni contraseñas.
 *
 * Este módulo no importa Electron: main.ts le pasa lo que necesita.
 */

import { join, resolve } from 'node:path';
import { ORIGINAL_APP_NAME, validateIdentityName } from '../../src/services/identity/rules';
import type { ThemeId } from '../../src/types/settings';

export const STYLE_ICON_FILES: Record<ThemeId, string> = { icarus: 'icarus', 'google-inspired': 'esencial', 'edge-inspired': 'panorama' };
export const STYLE_NAMES: Record<ThemeId, string> = { icarus: ORIGINAL_APP_NAME, 'google-inspired': 'ICARUS Esencial', 'edge-inspired': 'ICARUS Panorama' };
/** Los estilos (el tipo Record obliga a que estén todos). */
export const BRAND_STYLES = Object.keys(STYLE_ICON_FILES) as ThemeId[];
/** Icono de la identidad de la compilación en resources/icons (lo genera scripts/identity.mjs). */
export const BUILD_IDENTITY_ICON_FILE = 'identidad';

/** Identidad con la que se compiló (dist-electron/build-info.json). */
export interface BuildIdentityInfo {
  /** null = el nombre original. */
  name: string | null;
  /** Hay icono propio en resources/icons/identidad.(png|ico) y en el ejecutable. */
  icon: boolean;
}

export const NO_BUILD_IDENTITY: BuildIdentityInfo = { name: null, icon: false };

export function sanitizeBuildIdentity(raw: unknown): BuildIdentityInfo {
  if (!raw || typeof raw !== 'object') return NO_BUILD_IDENTITY;
  const record = raw as { name?: unknown; icon?: unknown };
  const name = typeof record.name === 'string' ? validateIdentityName(record.name) : null;
  return { name: name?.ok ? name.name : null, icon: record.icon === true };
}

/** Identidad personalizada que se guarda en branding.json (el icono, en la carpeta de datos). */
export interface CustomIdentityState {
  name: string | null;
  /** SHA-256 del PNG elegido (nombre de sus archivos en la carpeta «identidad»), o null. */
  iconHash: string | null;
}

export interface BrandingState {
  style: ThemeId;
  custom: CustomIdentityState;
}

export function sanitizeBranding(raw: unknown): BrandingState {
  const record = raw && typeof raw === 'object' ? (raw as { style?: unknown; custom?: unknown }) : {};
  const style = BRAND_STYLES.includes(record.style as ThemeId) ? (record.style as ThemeId) : 'icarus';
  const custom = record.custom && typeof record.custom === 'object' ? (record.custom as { name?: unknown; iconHash?: unknown }) : {};
  const name = typeof custom.name === 'string' ? validateIdentityName(custom.name) : null;
  const iconHash = typeof custom.iconHash === 'string' && /^[0-9a-f]{64}$/.test(custom.iconHash) ? custom.iconHash : null;
  return { style, custom: { name: name?.ok ? name.name : null, iconHash } };
}

export type IdentityIcon =
  /** Icono elegido en Apariencia (archivos en la carpeta de datos). */
  | { kind: 'custom'; hash: string }
  /** Icono incluido en resources/icons: el de un estilo o el de la compilación. */
  | { kind: 'bundled'; file: string; matchesExecutable: boolean };

export interface ResolvedIdentity {
  name: string;
  icon: IdentityIcon;
}

/** Nombre e icono efectivos según el estilo y las identidades de la compilación y del usuario. */
export function resolveIdentity(state: BrandingState, build: BuildIdentityInfo): ResolvedIdentity {
  const buildCustom = build.name !== null || build.icon;
  const style: ThemeId = buildCustom ? 'icarus' : state.style;
  const baseName = buildCustom ? (build.name ?? ORIGINAL_APP_NAME) : STYLE_NAMES[style];
  const baseIcon: IdentityIcon = build.icon
    ? { kind: 'bundled', file: BUILD_IDENTITY_ICON_FILE, matchesExecutable: true }
    : { kind: 'bundled', file: STYLE_ICON_FILES[style], matchesExecutable: style === 'google-inspired' };
  return {
    name: state.custom.name ?? baseName,
    icon: state.custom.iconHash ? { kind: 'custom', hash: state.custom.iconHash } : baseIcon,
  };
}

/** Archivos del icono personalizado en la carpeta «identidad» (el hash evita la caché de iconos de Windows). */
export function customIconFiles(identityDir: string, hash: string): { png: string; ico: string } {
  const base = join(identityDir, `icono-${hash.slice(0, 16)}`);
  return { png: `${base}.png`, ico: `${base}.ico` };
}

/** Archivo de imagen para la ventana (Windows: .ico; resto: .png). */
export function windowIconPath(icon: IdentityIcon, dirs: { iconsDir: string; identityDir: string }, platform: NodeJS.Platform): string {
  const ext = platform === 'win32' ? 'ico' : 'png';
  if (icon.kind === 'custom') return customIconFiles(dirs.identityDir, icon.hash)[ext];
  return join(dirs.iconsDir, `${icon.file}.${ext}`);
}

/**
 * Nombres de los accesos directos que crea el instalador: el visible de la compilación
 * (electron-builder.yml → shortcutName) y el original, por si vienen de una versión anterior.
 */
export function shortcutFiles(build: BuildIdentityInfo): string[] {
  return [...new Set([build.name ?? ORIGINAL_APP_NAME, ORIGINAL_APP_NAME])].map((name) => `${name}.lnk`);
}

/** Accesos directos por usuario que crea el instalador de Windows. */
export function windowsShortcutPaths(appData: string, desktop: string, files: string[] = shortcutFiles(NO_BUILD_IDENTITY)): string[] {
  return files.flatMap((file) => [
    join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs', file),
    join(desktop, file),
    join(appData, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar', file),
  ]);
}

export interface ShortcutInfo {
  target: string;
  icon?: string;
  iconIndex?: number;
}

export interface ShortcutIcon {
  icon: string;
  iconIndex: number;
}

const samePath = (a: string, b: string) => resolve(a).toLowerCase() === resolve(b).toLowerCase();

/**
 * Icono que debe tener cada acceso directo: el personalizado, el de un estilo o, si coincide
 * con el del ejecutable (ICARUS o la identidad de la compilación), el del propio ejecutable
 * (el que puso el instalador).
 */
export function shortcutIcon(icon: IdentityIcon, dirs: { iconsDir: string; identityDir: string }, execPath: string): ShortcutIcon {
  if (icon.kind === 'custom') return { icon: customIconFiles(dirs.identityDir, icon.hash).ico, iconIndex: 0 };
  return icon.matchesExecutable ? { icon: execPath, iconIndex: 0 } : { icon: join(dirs.iconsDir, `${icon.file}.ico`), iconIndex: 0 };
}

/**
 * Accesos directos que hay que cambiar: los que existen, abren este ejecutable y aún no
 * tienen el icono deseado. Los de otros programas (u otra copia de ICARUS) no se tocan.
 */
export function shortcutsToUpdate(paths: string[], read: (path: string) => ShortcutInfo | null, execPath: string, wanted: ShortcutIcon): string[] {
  return paths.filter((path) => {
    const link = read(path);
    if (!link || !link.target || !samePath(link.target, execPath)) return false;
    const icon = link.icon || link.target;
    return !samePath(icon, wanted.icon) || (link.iconIndex ?? 0) !== wanted.iconIndex;
  });
}
