// @vitest-environment node
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  customIconFiles,
  NO_BUILD_IDENTITY,
  resolveIdentity,
  sanitizeBranding,
  sanitizeBuildIdentity,
  shortcutFiles,
  shortcutIcon,
  shortcutsToUpdate,
  STYLE_NAMES,
  windowIconPath,
  windowsShortcutPaths,
  type BrandingState,
  type ShortcutInfo,
} from './branding';

const EXE = join('/usuarios/ana/AppData/Local/Programs/icarus-browser', 'ICARUS Browser.exe');
const ICONS = join('/usuarios/ana/AppData/Local/Programs/icarus-browser', 'resources', 'icons');
const IDENTITY = join('/usuarios/ana/AppData/Roaming/ICARUS Browser', 'identidad');
const DIRS = { iconsDir: ICONS, identityDir: IDENTITY };
const HASH = 'a'.repeat(64);
const state = (style: BrandingState['style'], custom: Partial<BrandingState['custom']> = {}): BrandingState => ({
  style,
  custom: { name: null, iconHash: null, ...custom },
});

describe('icono y nombre de la aplicación según el estilo', () => {
  it('nombres propios de ICARUS para cada estilo', () => {
    expect(STYLE_NAMES).toEqual({ icarus: 'ICARUS Browser', 'google-inspired': 'ICARUS Esencial', 'edge-inspired': 'ICARUS Panorama' });
    expect(Object.values(STYLE_NAMES).join(' ')).not.toMatch(/chrome|edge|google|microsoft/i);
  });

  it('el estilo y la identidad guardados se validan', () => {
    expect(sanitizeBranding({ style: 'edge-inspired' })).toEqual(state('edge-inspired'));
    expect(sanitizeBranding({ style: 'chrome' })).toEqual(state('icarus'));
    expect(sanitizeBranding(null)).toEqual(state('icarus'));
    expect(sanitizeBranding({ style: 'icarus', custom: { name: ' Nova ', iconHash: HASH } })).toEqual(state('icarus', { name: 'Nova', iconHash: HASH }));
    expect(sanitizeBranding({ custom: { name: 'Google Chrome', iconHash: '../../x' } })).toEqual(state('icarus', { name: 'Google Chrome' }));
    expect(sanitizeBuildIdentity({ name: 'Nova', icon: true })).toEqual({ name: 'Nova', icon: true });
    expect(sanitizeBuildIdentity({ name: 'Microsoft Edge', icon: 'sí' })).toEqual({ name: 'Microsoft Edge', icon: false });
    expect(sanitizeBuildIdentity(undefined)).toEqual(NO_BUILD_IDENTITY);
  });

  it('cada estilo usa su .ico; ICARUS vuelve al icono del ejecutable', () => {
    const icon = (style: BrandingState['style']) => resolveIdentity(state(style), NO_BUILD_IDENTITY).icon;
    expect(shortcutIcon(icon('edge-inspired'), DIRS, EXE)).toEqual({ icon: join(ICONS, 'panorama.ico'), iconIndex: 0 });
    expect(shortcutIcon(icon('google-inspired'), DIRS, EXE)).toEqual({ icon: join(ICONS, 'esencial.ico'), iconIndex: 0 });
    expect(shortcutIcon(icon('icarus'), DIRS, EXE)).toEqual({ icon: EXE, iconIndex: 0 });
    expect(windowIconPath(icon('google-inspired'), DIRS, 'linux')).toBe(join(ICONS, 'esencial.png'));
    expect(windowIconPath(icon('google-inspired'), DIRS, 'win32')).toBe(join(ICONS, 'esencial.ico'));
  });

  it('solo cambia los accesos directos de este ICARUS que aún no tienen el icono', () => {
    const [startMenu, desktop, pinned] = windowsShortcutPaths('/AppData/Roaming', '/Escritorio');
    expect(startMenu).toBe(join('/AppData/Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'ICARUS Browser.lnk'));
    const links: Record<string, ShortcutInfo | null> = {
      // El instalador no pone icono: se usa el del ejecutable.
      [startMenu!]: { target: EXE, icon: '' },
      // Ya tiene el de Panorama (otra mayúscula: Windows no distingue).
      [desktop!]: { target: EXE, icon: join(ICONS, 'PANORAMA.ico'), iconIndex: 0 },
      // No está anclado.
      [pinned!]: null,
      // Otro programa con el mismo nombre de acceso directo.
      '/otro.lnk': { target: '/Programas/otro/otro.exe', icon: '' },
    };
    const read = (path: string) => links[path] ?? null;
    const panorama = shortcutIcon(resolveIdentity(state('edge-inspired'), NO_BUILD_IDENTITY).icon, DIRS, EXE);
    expect(shortcutsToUpdate([startMenu!, desktop!, pinned!, '/otro.lnk'], read, EXE, panorama)).toEqual([startMenu]);
    // Volver a ICARUS: el del escritorio recupera el icono del ejecutable; el del menú ya lo tiene.
    const icarus = shortcutIcon(resolveIdentity(state('icarus'), NO_BUILD_IDENTITY).icon, DIRS, EXE);
    expect(shortcutsToUpdate([startMenu!, desktop!, pinned!, '/otro.lnk'], read, EXE, icarus)).toEqual([desktop]);
  });
});

describe('identidad personalizada y de la compilación', () => {
  it('sin identidad, el nombre y el icono son los del estilo', () => {
    expect(resolveIdentity(state('google-inspired'), NO_BUILD_IDENTITY)).toEqual({
      name: 'ICARUS Esencial',
      icon: { kind: 'bundled', file: 'esencial', matchesExecutable: false },
    });
  });

  it('la identidad personalizada gana; cada parte por separado', () => {
    expect(resolveIdentity(state('edge-inspired', { name: 'Nova' }), NO_BUILD_IDENTITY)).toEqual({
      name: 'Nova',
      icon: { kind: 'bundled', file: 'panorama', matchesExecutable: false },
    });
    const withIcon = resolveIdentity(state('edge-inspired', { iconHash: HASH }), NO_BUILD_IDENTITY);
    expect(withIcon).toEqual({ name: 'ICARUS Panorama', icon: { kind: 'custom', hash: HASH } });
    const files = customIconFiles(IDENTITY, HASH);
    expect(files).toEqual({ png: join(IDENTITY, `icono-${'a'.repeat(16)}.png`), ico: join(IDENTITY, `icono-${'a'.repeat(16)}.ico`) });
    expect(windowIconPath(withIcon.icon, DIRS, 'win32')).toBe(files.ico);
    expect(shortcutIcon(withIcon.icon, DIRS, EXE)).toEqual({ icon: files.ico, iconIndex: 0 });
  });

  it('la identidad de la compilación sustituye a las variantes de los estilos', () => {
    const build = { name: 'Nova', icon: true };
    const resolved = resolveIdentity(state('google-inspired'), build);
    expect(resolved).toEqual({ name: 'Nova', icon: { kind: 'bundled', file: 'identidad', matchesExecutable: true } });
    // Su icono es el del ejecutable: los accesos directos vuelven a él.
    expect(shortcutIcon(resolved.icon, DIRS, EXE)).toEqual({ icon: EXE, iconIndex: 0 });
    // Solo nombre: el icono es el original de ICARUS, no el del estilo.
    expect(resolveIdentity(state('edge-inspired'), { name: 'Nova', icon: false }).icon).toEqual({ kind: 'bundled', file: 'icarus', matchesExecutable: true });
    // Y la personalizada sigue ganando.
    expect(resolveIdentity(state('icarus', { name: 'Otra' }), build).name).toBe('Otra');
  });

  it('busca los accesos directos con el nombre visible de la compilación y con el original', () => {
    expect(shortcutFiles(NO_BUILD_IDENTITY)).toEqual(['ICARUS Browser.lnk']);
    expect(shortcutFiles({ name: 'Nova', icon: false })).toEqual(['Nova.lnk', 'ICARUS Browser.lnk']);
    expect(windowsShortcutPaths('/AppData', '/Escritorio', shortcutFiles({ name: 'Nova', icon: false }))).toHaveLength(6);
  });
});
