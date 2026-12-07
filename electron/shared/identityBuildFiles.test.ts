// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  androidAdaptiveIcon,
  androidIdentityValues,
  androidString,
  applyAndroidStrings,
  applyBuilderIdentity,
  applyIosProject,
  matchLineEndings,
  ORIGINAL_BUILD_IDENTITY,
  type BuildIdentity,
} from '../../src/services/identity/buildFiles';

const root = join(__dirname, '..', '..');
// Con LF, como en el repositorio: Git en Windows (core.autocrlf) puede darlos con CRLF.
const read = (path: string) => readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n');
const crlf = (text: string) => text.replace(/\n/g, '\r\n');
const custom: BuildIdentity = { name: "Nova d'Ana & Co", icon: true };

describe('identidad original', () => {
  // Con la identidad original, cada archivo queda exactamente como está en el repositorio:
  // así «restaurar» deja todo como estaba y «comprobar» detecta cualquier diferencia.
  it('reproduce los archivos del repositorio', () => {
    for (const path of ['electron-builder.yml']) expect(applyBuilderIdentity(read(path), ORIGINAL_BUILD_IDENTITY)).toBe(read(path));
    const strings = 'mobile/android/app/src/main/res/values/strings.xml';
    expect(applyAndroidStrings(read(strings), ORIGINAL_BUILD_IDENTITY)).toBe(read(strings));
    expect(androidIdentityValues(ORIGINAL_BUILD_IDENTITY)).toBe(read('mobile/android/app/src/main/res/values/identity.xml'));
    for (const icon of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
      expect(androidAdaptiveIcon(ORIGINAL_BUILD_IDENTITY)).toBe(read(`mobile/android/app/src/main/res/mipmap-anydpi-v26/${icon}`));
    }
    expect(applyIosProject(read('mobile/ios/App/project.yml'), ORIGINAL_BUILD_IDENTITY)).toBe(read('mobile/ios/App/project.yml'));
  });

  it('aplicar y restaurar vuelve al original', () => {
    const yml = read('electron-builder.yml');
    expect(applyBuilderIdentity(applyBuilderIdentity(yml, custom), ORIGINAL_BUILD_IDENTITY)).toBe(yml);
    const project = read('mobile/ios/App/project.yml');
    expect(applyIosProject(applyIosProject(project, custom), ORIGINAL_BUILD_IDENTITY)).toBe(project);
  });

  it('respeta los finales de línea CRLF (Git en Windows)', () => {
    const yml = crlf(read('electron-builder.yml'));
    expect(applyBuilderIdentity(yml, ORIGINAL_BUILD_IDENTITY)).toBe(yml);
    expect(applyBuilderIdentity(yml, custom)).toBe(crlf(applyBuilderIdentity(read('electron-builder.yml'), custom)));
    const strings = crlf(read('mobile/android/app/src/main/res/values/strings.xml'));
    expect(applyAndroidStrings(strings, custom)).toBe(crlf(applyAndroidStrings(read('mobile/android/app/src/main/res/values/strings.xml'), custom)));
    const project = crlf(read('mobile/ios/App/project.yml'));
    expect(applyIosProject(applyIosProject(project, custom), ORIGINAL_BUILD_IDENTITY)).toBe(project);
    const values = androidIdentityValues(ORIGINAL_BUILD_IDENTITY);
    expect(matchLineEndings(values, crlf(values))).toBe(crlf(values));
    expect(matchLineEndings(values, values)).toBe(values);
    expect(matchLineEndings(values, '')).toBe(values);
  });
});

describe('identidad personalizada', () => {
  it('electron-builder: nombre visible e iconos, sin tocar el nombre interno', () => {
    const yml = applyBuilderIdentity(read('electron-builder.yml'), custom);
    expect(yml).toContain(`shortcutName: &identityName "Nova d'Ana & Co"`);
    expect(yml).toContain('icon: &identityIco build/icons/identidad.ico');
    expect(yml).toContain('icon: &identityPng build/icons/identidad.png');
    expect(yml).toContain('title: "Nova d\'Ana & Co ${version}"');
    // Lo interno sigue igual: ejecutable, carpeta de datos, desinstalador y actualizaciones.
    expect(yml).toContain('productName: ICARUS Browser');
    expect(yml).toContain('appId: io.github.saaqes.icarusbrowser');
    expect(yml).toContain('artifactName: ICARUS-Browser-Setup-${version}.${ext}');
    // Los comentarios que mencionan las anclas no se tocan.
    expect(yml).toContain('las anclas &identityName, &identityIco e &identityPng');
  });

  it('Android: nombre escapado, icono adaptable propio y marca de identidad', () => {
    const strings = applyAndroidStrings(read('mobile/android/app/src/main/res/values/strings.xml'), custom);
    expect(strings).toContain(`<string name="app_name">Nova d\\'Ana &amp; Co</string>`);
    expect(strings).toContain('<string name="app_name_esencial">ICARUS Esencial</string>');
    expect(androidIdentityValues(custom, '#1a2b3c')).toContain('<bool name="custom_identity">true</bool>');
    expect(androidIdentityValues(custom, '#1a2b3c')).toContain('<color name="icarus_identity_background">#1A2B3C</color>');
    expect(androidIdentityValues({ name: 'Nova', icon: false })).toContain('<bool name="custom_identity">true</bool>');
    expect(androidAdaptiveIcon(custom)).toContain('@mipmap/ic_launcher_identidad_foreground');
    expect(androidAdaptiveIcon(custom)).not.toContain('monochrome');
    expect(androidString('@Nova')).toBe('\\@Nova');
  });

  it('iPhone: nombre bajo el icono e icono principal propio; PRODUCT_NAME y bundle id no cambian', () => {
    const project = applyIosProject(read('mobile/ios/App/project.yml'), custom);
    expect(project).toContain(`CFBundleDisplayName: "Nova d'Ana & Co"`);
    expect(project).toContain('ICARUSCustomIdentity: true');
    expect(project).toContain('ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon-Identidad');
    expect(project).toContain('PRODUCT_NAME: ICARUS');
    expect(project).toContain('PRODUCT_BUNDLE_IDENTIFIER: io.github.saaqes.icarusbrowser');
    // Solo nombre: el icono principal sigue siendo el de ICARUS.
    expect(applyIosProject(read('mobile/ios/App/project.yml'), { name: 'Nova', icon: false })).toContain('ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon\n');
  });
});
