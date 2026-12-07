/**
 * Cambios de texto que aplica el script de compilación (scripts/identity.mjs) para llevar la
 * identidad visible a los instaladores, los accesos directos y las apps móviles.
 *
 * Solo tocan valores visibles (nombre bajo el icono, accesos directos, Dock, instalador) y las
 * referencias al icono. Nunca el nombre interno: productName, appId, applicationId,
 * PRODUCT_NAME de iOS ni el bundle id siguen siendo los de ICARUS, para que las
 * actualizaciones y los datos del usuario no cambien de sitio.
 *
 * Funciones puras y deterministas: con la identidad original devuelven exactamente los
 * archivos originales, lo que permite restaurarla y comprobar que todo está al día.
 */

import { ORIGINAL_APP_NAME } from './rules';

/** Identidad que se compila. `name` null = el nombre original de cada plataforma. */
export interface BuildIdentity {
  name: string | null;
  /** Hay icono personalizado (generado en build/icons/identidad.*, Android e iPhone). */
  icon: boolean;
}

export const ORIGINAL_BUILD_IDENTITY: BuildIdentity = { name: null, icon: false };

/** Nombre original bajo el icono en Android e iPhone. */
export const ORIGINAL_MOBILE_NAME = 'ICARUS';

/** Archivos que genera el script cuando hay icono personalizado (rutas desde la raíz). */
export const IDENTITY_ICON_FILES = {
  desktopPng: 'build/icons/identidad.png',
  desktopIco: 'build/icons/identidad.ico',
  iosIconSet: 'mobile/ios/App/Resources/Assets.xcassets/AppIcon-Identidad.appiconset',
  androidRes: 'mobile/android/app/src/main/res',
  androidForeground: 'ic_launcher_identidad_foreground.png',
} as const;

/** Densidades de Android y lado del primer plano del icono adaptable (108 dp). */
export const ANDROID_DENSITIES = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 } as const;

export class IdentityFileError extends Error {}

function replaceOnce(text: string, pattern: RegExp, replacement: string, what: string): string {
  if (!pattern.test(text)) throw new IdentityFileError(`No se encontró ${what}`);
  return text.replace(pattern, replacement);
}

/**
 * Git en Windows (core.autocrlf) puede dar los archivos con finales de línea CRLF: se
 * transforman con LF y se devuelven con los finales que tenían.
 */
function keepingLineEndings(text: string, transform: (lf: string) => string): string {
  const crlf = text.includes('\r\n');
  const result = transform(crlf ? text.replace(/\r\n/g, '\n') : text);
  return crlf ? result.replace(/\n/g, '\r\n') : result;
}

/** Un archivo generado entero (con LF), con los finales de línea del archivo que sustituye. */
export function matchLineEndings(generated: string, current: string): string {
  return current.includes('\r\n') ? generated.replace(/\r?\n/g, '\r\n') : generated;
}

/* -------------------------------- Escritorio -------------------------------- */

const YAML_STRING = String.raw`"(?:[^"\\]|\\.)*"`;

/**
 * electron-builder.yml: el nombre y los iconos están en anclas YAML (&identityName,
 * &identityIco, &identityPng) que reutilizan los accesos directos, el desinstalador, el
 * Dock, el menú de macOS y la entrada de Linux; y el título del .dmg.
 */
export function applyBuilderIdentity(yml: string, identity: BuildIdentity): string {
  return keepingLineEndings(yml, (lf) => builderIdentity(lf, identity));
}

function builderIdentity(yml: string, identity: BuildIdentity): string {
  const name = identity.name ?? ORIGINAL_APP_NAME;
  const ico = identity.icon ? IDENTITY_ICON_FILES.desktopIco : 'build/icons/esencial.ico';
  const png = identity.icon ? IDENTITY_ICON_FILES.desktopPng : 'build/icon.png';
  // Solo la definición del ancla (tras «clave: »), no las menciones en los comentarios.
  let text = replaceOnce(yml, new RegExp(String.raw`^(\s*\w+: &identityName )${YAML_STRING}$`, 'm'), `$1${JSON.stringify(name)}`, 'el ancla &identityName');
  text = replaceOnce(text, /^(\s*\w+: &identityIco )\S+$/m, `$1${ico}`, 'el ancla &identityIco');
  text = replaceOnce(text, /^(\s*\w+: &identityPng )\S+$/m, `$1${png}`, 'el ancla &identityPng');
  return replaceOnce(
    text,
    new RegExp(String.raw`^(dmg:\n(?:  .*\n)*?  title: )${YAML_STRING}$`, 'm'),
    `$1${JSON.stringify(`${name} \${version}`)}`,
    'el título del .dmg',
  );
}

/* ---------------------------------- Android --------------------------------- */

/** Texto para un recurso <string> de Android. */
export function androidString(text: string): string {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"');
  return /^[@?]/.test(escaped) ? `\\${escaped}` : escaped;
}

/** strings.xml: nombre de la app (bajo el icono con la identidad o con el estilo ICARUS). */
export function applyAndroidStrings(xml: string, identity: BuildIdentity): string {
  const name = androidString(identity.name ?? ORIGINAL_MOBILE_NAME);
  return keepingLineEndings(xml, (lf) => replaceOnce(lf, /<string name="app_name">[^<]*<\/string>/, `<string name="app_name">${name}</string>`, 'app_name en strings.xml'));
}

/** values/identity.xml: si la app usa una identidad personalizada y el fondo de su icono. */
export function androidIdentityValues(identity: BuildIdentity, background = '#FFFFFF'): string {
  const custom = identity.name !== null || identity.icon;
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Identidad visible de la app. La escribe scripts/identity.mjs: no la edites a mano. -->
<resources>
    <!-- true: el lanzador muestra siempre el nombre y el icono de la identidad, sea cual sea el estilo. -->
    <bool name="custom_identity">${custom}</bool>
    <bool name="esencial_default">${!custom}</bool>
    <item type="mipmap" name="application_icon">${custom ? '@mipmap/ic_launcher' : '@mipmap/ic_launcher_esencial'}</item>
    <color name="icarus_identity_background">${identity.icon ? background.toUpperCase() : '#FFFFFF'}</color>
</resources>
`;
}

/** mipmap-anydpi-v26/ic_launcher.xml e ic_launcher_round.xml. */
export function androidAdaptiveIcon(identity: BuildIdentity): string {
  return identity.icon
    ? `<?xml version="1.0" encoding="utf-8"?>
<!-- Icono de la identidad personalizada (scripts/identity.mjs). -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/icarus_identity_background" />
    <foreground android:drawable="@mipmap/ic_launcher_identidad_foreground" />
</adaptive-icon>
`
    : `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/icarus_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />
</adaptive-icon>
`;
}

/* ---------------------------------- iPhone ---------------------------------- */

/** project.yml (XcodeGen): nombre bajo el icono, icono principal y marca de identidad. */
export function applyIosProject(yml: string, identity: BuildIdentity): string {
  return keepingLineEndings(yml, (lf) => iosProject(lf, identity));
}

function iosProject(yml: string, identity: BuildIdentity): string {
  const custom = identity.name !== null || identity.icon;
  let text = replaceOnce(
    yml,
    new RegExp(String.raw`^(\s+CFBundleDisplayName: )${YAML_STRING}$`, 'm'),
    `$1${JSON.stringify(identity.name ?? ORIGINAL_MOBILE_NAME)}`,
    'CFBundleDisplayName en project.yml',
  );
  text = replaceOnce(text, /^(\s+ICARUSCustomIdentity: )(true|false)$/m, `$1${custom}`, 'ICARUSCustomIdentity en project.yml');
  return replaceOnce(
    text,
    /^(\s+ASSETCATALOG_COMPILER_APPICON_NAME: )\S+$/m,
    `$1${identity.icon ? 'AppIcon-Identidad' : 'AppIcon'}`,
    'ASSETCATALOG_COMPILER_APPICON_NAME en project.yml',
  );
}

export function iosIconSetContents(): string {
  return `${JSON.stringify(
    { images: [{ filename: 'AppIcon-Identidad.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }], info: { author: 'xcode', version: 1 } },
    null,
    2,
  )}\n`;
}
