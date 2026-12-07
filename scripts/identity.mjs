/**
 * Identidad visible de ICARUS en las compilaciones: el nombre y el icono de los instaladores,
 * los accesos directos, el Dock, el menú de macOS y las apps de Android e iPhone.
 *
 * La identidad se guarda en branding/ (identity.json e icon.png) y este script la lleva a los
 * archivos de cada plataforma, igual que scripts/release/version.mjs hace con la versión:
 *
 *   npm run identity -- apply icarus-identidad.json   # archivo exportado desde Apariencia
 *   npm run identity -- apply --name "Nova" --icon logo.png
 *   npm run identity -- sync                          # vuelve a generar a partir de branding/
 *   npm run identity -- reset                         # vuelve a la identidad original de ICARUS
 *   npm run identity -- check                         # comprueba que todo está al día (CI)
 *
 * Solo cambia lo visible. El nombre interno no cambia nunca: productName («ICARUS Browser»:
 * ejecutable, carpeta de datos, desinstalador, clave de las cookies), appId, applicationId,
 * PRODUCT_NAME y el bundle id de iOS. Así las actualizaciones siguen funcionando y no se
 * mueven ni se borran perfiles, historial ni contraseñas.
 *
 * Con «apply» la identidad se sustituye entera: lo que no se indique (nombre o icono) vuelve
 * al original. Los iconos se convierten con el Chromium de Playwright (como
 * scripts/generate-style-icons.mjs): ICO de 16 a 256 px y PNG de 1024 px para escritorio, icono
 * adaptable de Android (cinco densidades) y PNG opaco de 1024 px para iPhone.
 *
 * Necesita dist-electron (npm run build:electron) para compartir las reglas con la aplicación.
 * Ver docs/IDENTITY.md.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { deflateSync } from 'node:zlib';

const require = createRequire(import.meta.url);
const projectDir = resolve(fileURLToPath(new URL('..', import.meta.url)));
const compiledDir = join(projectDir, 'dist-electron', 'src', 'services', 'identity');

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!existsSync(join(compiledDir, 'buildFiles.js')) || !existsSync(join(projectDir, 'dist-electron', 'package.json'))) {
  fail('Falta dist-electron: ejecuta antes «npm run build:electron».');
}
const rules = require(join(compiledDir, 'rules.js'));
const files = require(join(compiledDir, 'buildFiles.js'));
const { buildIco, ICO_SIZES } = require(join(compiledDir, 'ico.js'));

const BRANDING_DIR = join(projectDir, 'branding');
const IDENTITY_JSON = join(BRANDING_DIR, 'identity.json');
const SOURCE_ICON = join(BRANDING_DIR, 'icon.png');
const ANDROID_RES = join(projectDir, files.IDENTITY_ICON_FILES.androidRes);
const IOS_ICONSET = join(projectDir, files.IDENTITY_ICON_FILES.iosIconSet);

/** Archivos de texto que dependen de la identidad: ruta → función que da su contenido. */
const TEXT_FILES = [
  ['electron-builder.yml', (current, identity) => files.applyBuilderIdentity(current, identity)],
  ['mobile/android/app/src/main/res/values/strings.xml', (current, identity) => files.applyAndroidStrings(current, identity)],
  ['mobile/android/app/src/main/res/values/identity.xml', (_current, identity, extra) => files.androidIdentityValues(identity, extra.background)],
  ['mobile/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml', (_current, identity) => files.androidAdaptiveIcon(identity)],
  ['mobile/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml', (_current, identity) => files.androidAdaptiveIcon(identity)],
  ['mobile/ios/App/project.yml', (current, identity) => files.applyIosProject(current, identity)],
];

/** Iconos generados (solo existen con icono personalizado). */
function generatedIconFiles() {
  return [
    join(projectDir, files.IDENTITY_ICON_FILES.desktopPng),
    join(projectDir, files.IDENTITY_ICON_FILES.desktopIco),
    ...Object.keys(files.ANDROID_DENSITIES).map((density) => join(ANDROID_RES, `mipmap-${density}`, files.IDENTITY_ICON_FILES.androidForeground)),
    join(IOS_ICONSET, 'AppIcon-Identidad.png'),
    join(IOS_ICONSET, 'Contents.json'),
  ];
}

/** Identidad guardada en branding/ (o la original). */
function readBranding() {
  if (!existsSync(IDENTITY_JSON)) return { identity: files.ORIGINAL_BUILD_IDENTITY, background: '#FFFFFF' };
  let raw;
  try {
    raw = JSON.parse(readFileSync(IDENTITY_JSON, 'utf8'));
  } catch {
    fail(`${IDENTITY_JSON} no es JSON válido.`);
  }
  let name = null;
  if (raw.name !== null && raw.name !== undefined) {
    const result = typeof raw.name === 'string' ? rules.validateIdentityName(raw.name) : { ok: false, reason: 'required' };
    if (!result.ok) fail(`El nombre de ${IDENTITY_JSON} no es válido (${result.reason}). Ver docs/IDENTITY.md.`);
    name = result.name;
  }
  const icon = raw.icon === 'icon.png';
  if (icon && !existsSync(SOURCE_ICON)) fail(`${IDENTITY_JSON} usa icon.png, pero falta ${SOURCE_ICON}.`);
  const background = typeof raw.background === 'string' && /^#[0-9a-f]{6}$/i.test(raw.background) ? raw.background.toUpperCase() : '#FFFFFF';
  return { identity: { name, icon }, background };
}

/** Contenido esperado de cada archivo de texto. */
function expectedTexts(identity, background) {
  return TEXT_FILES.map(([path, transform]) => {
    const full = join(projectDir, path);
    const current = existsSync(full) ? readFileSync(full, 'utf8') : '';
    try {
      // Con los finales de línea que ya tenga el archivo (CRLF con Git en Windows).
      return { path, full, current, expected: files.matchLineEndings(transform(current, identity, { background }), current) };
    } catch (error) {
      fail(`${path}: ${error.message}. ¿Se editó a mano? Ver docs/IDENTITY.md.`);
    }
  });
}

function writeTexts(identity, background) {
  for (const file of expectedTexts(identity, background)) {
    if (file.current !== file.expected) {
      writeFileSync(file.full, file.expected);
      console.log(`  ${file.path}`);
    }
  }
}

/* --------------------------------- Iconos --------------------------------- */

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml' };

async function withRenderer(callback) {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch {
    fail('Para convertir el icono hace falta Playwright con Chromium (npm i -D playwright && npx playwright install chromium).');
  }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent('<!doctype html><title>icono</title>');
    return await callback(page);
  } finally {
    await browser.close();
  }
}

/**
 * Dibuja la imagen en un lienzo cuadrado de `size` px: entera (sin recortar ni deformar),
 * ocupando la fracción `scale` del lado y centrada, sobre `background` (o transparente).
 */
async function render(page, dataUrl, { size, scale = 1, background = null }) {
  const base64 = await page.evaluate(
    async ({ dataUrl, size, scale, background }) => {
      const image = new Image();
      image.src = dataUrl;
      await image.decode();
      const width = image.naturalWidth || size;
      const height = image.naturalHeight || size;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext('2d');
      if (background) {
        context.fillStyle = background;
        context.fillRect(0, 0, size, size);
      }
      const box = size * scale;
      const ratio = box / Math.max(width, height);
      const w = width * ratio;
      const h = height * ratio;
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, (size - w) / 2, (size - h) / 2, w, h);
      if (!background) return canvas.toDataURL('image/png').split(',')[1];
      // Opaco: se devuelven los píxeles RGB para escribir un PNG sin canal alfa.
      const { data } = context.getImageData(0, 0, size, size);
      const rgb = new Uint8Array(size * size * 3);
      for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
        rgb[j] = data[i];
        rgb[j + 1] = data[i + 1];
        rgb[j + 2] = data[i + 2];
      }
      let binary = '';
      for (let i = 0; i < rgb.length; i += 0x8000) binary += String.fromCharCode(...rgb.subarray(i, i + 0x8000));
      return btoa(binary);
    },
    { dataUrl, size, scale, background },
  );
  const bytes = Buffer.from(base64, 'base64');
  return background ? encodeRgbPng(size, size, bytes) : bytes;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/** PNG de color verdadero sin canal alfa (tipo 2), como exige App Store para el icono. */
function encodeRgbPng(width, height, rgb) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.writeUInt8(8, 8); // bits por canal
  header.writeUInt8(2, 9); // RGB
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    rows[y * (width * 3 + 1)] = 0; // sin filtro
    rgb.copy(rows, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(rows, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Color medio del borde de la imagen (fondo del icono de Android e iPhone); blanco si es transparente. */
async function borderColor(page, dataUrl) {
  return page.evaluate(async (dataUrl) => {
    const image = new Image();
    image.src = dataUrl;
    await image.decode();
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0, size, size);
    const { data } = context.getImageData(0, 0, size, size);
    let r = 0;
    let g = 0;
    let b = 0;
    let opaque = 0;
    let total = 0;
    for (let i = 0; i < size; i += 1) {
      for (const [x, y] of [[i, 0], [i, size - 1], [0, i], [size - 1, i]]) {
        const at = (y * size + x) * 4;
        total += 1;
        if (data[at + 3] > 200) {
          opaque += 1;
          r += data[at];
          g += data[at + 1];
          b += data[at + 2];
        }
      }
    }
    if (opaque < total * 0.6) return '#FFFFFF';
    const hex = (value) => Math.round(value / opaque).toString(16).padStart(2, '0');
    return `#${hex(r)}${hex(g)}${hex(b)}`.toUpperCase();
  }, dataUrl);
}

/** Genera todos los iconos a partir del PNG maestro de branding/. Devuelve el color de fondo. */
async function generateIcons(sourcePng) {
  const dataUrl = `data:image/png;base64,${sourcePng.toString('base64')}`;
  return withRenderer(async (page) => {
    const background = await borderColor(page, dataUrl);
    // Escritorio: PNG de 1024 px (macOS, Linux y la ventana) e ICO de 16 a 256 px (Windows).
    mkdirSync(dirname(join(projectDir, files.IDENTITY_ICON_FILES.desktopPng)), { recursive: true });
    writeFileSync(join(projectDir, files.IDENTITY_ICON_FILES.desktopPng), await render(page, dataUrl, { size: 1024 }));
    const images = [];
    for (const size of ICO_SIZES) images.push({ size, png: await render(page, dataUrl, { size }) });
    writeFileSync(join(projectDir, files.IDENTITY_ICON_FILES.desktopIco), Buffer.from(buildIco(images)));
    // Android: primer plano del icono adaptable (108 dp) con la imagen en la zona segura (66 dp).
    for (const [density, size] of Object.entries(files.ANDROID_DENSITIES)) {
      const dir = join(ANDROID_RES, `mipmap-${density}`);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, files.IDENTITY_ICON_FILES.androidForeground), await render(page, dataUrl, { size, scale: 66 / 108 }));
    }
    // iPhone: 1024 px a sangre y opaco (App Store rechaza la transparencia); iOS redondea las esquinas.
    mkdirSync(IOS_ICONSET, { recursive: true });
    writeFileSync(join(IOS_ICONSET, 'AppIcon-Identidad.png'), await render(page, dataUrl, { size: 1024, background }));
    writeFileSync(join(IOS_ICONSET, 'Contents.json'), files.iosIconSetContents());
    return background;
  });
}

function removeGeneratedIcons() {
  for (const path of generatedIconFiles()) rmSync(path, { force: true });
  rmSync(IOS_ICONSET, { recursive: true, force: true });
  // Las carpetas de densidad solo existen para el icono de la identidad: se quitan si quedan vacías.
  for (const density of Object.keys(files.ANDROID_DENSITIES)) {
    const dir = join(ANDROID_RES, `mipmap-${density}`);
    if (existsSync(dir) && readdirSync(dir).length === 0) rmSync(dir, { recursive: true, force: true });
  }
}

/** Imagen de origen → PNG cuadrado de 1024 px (branding/icon.png). */
async function normalizeSource(buffer, mime) {
  const dataUrl = `data:${mime};base64,${buffer.toString('base64')}`;
  return withRenderer(async (page) => {
    const size = await page.evaluate(async (dataUrl) => {
      const image = new Image();
      image.src = dataUrl;
      await image.decode();
      return Math.max(image.naturalWidth, image.naturalHeight);
    }, dataUrl);
    if (size && size < 32) fail('La imagen es demasiado pequeña (mínimo 32 px).');
    if (size && size < 512) console.warn(`Aviso: la imagen mide ${size} px; se ampliará a 1024 px y puede verse borrosa (mejor 1024 px).`);
    return render(page, dataUrl, { size: rules.IDENTITY_ICON_SIZE });
  });
}

/* -------------------------------- Comandos -------------------------------- */

async function sync() {
  const { identity } = readBranding();
  console.log(identity.name || identity.icon ? `Identidad: ${identity.name ?? '(nombre original)'}${identity.icon ? ' con icono propio' : ''}` : 'Identidad original de ICARUS');
  let background = '#FFFFFF';
  if (identity.icon) {
    background = await generateIcons(readFileSync(SOURCE_ICON));
    // El color de fondo se guarda para que «check» no necesite Chromium.
    const raw = JSON.parse(readFileSync(IDENTITY_JSON, 'utf8'));
    if (raw.background !== background) writeFileSync(IDENTITY_JSON, `${JSON.stringify({ ...raw, background }, null, 2)}\n`);
  } else {
    removeGeneratedIcons();
  }
  writeTexts(identity, background);
  console.log('Listo. Las apps se compilan con esta identidad (ver docs/IDENTITY.md).');
}

async function apply(args) {
  const { positionals, values } = parseArgs({ args, allowPositionals: true, options: { name: { type: 'string' }, icon: { type: 'string' } } });
  let name = null;
  let icon = null;
  if (positionals[0]) {
    if (values.name !== undefined || values.icon !== undefined) fail('Usa un archivo exportado o --name/--icon, no ambos.');
    const parsed = rules.parseIdentityFile(readFileSync(resolve(positionals[0]), 'utf8'));
    if (!parsed.ok) fail(`El archivo no es una identidad de ICARUS válida (${parsed.reason}${parsed.detail ? `: ${parsed.detail}` : ''}).`);
    name = parsed.name;
    if (parsed.icon) icon = await normalizeSource(Buffer.from(parsed.icon.split(',')[1], 'base64'), 'image/png');
  } else {
    if (values.name === undefined && values.icon === undefined) fail('Indica un archivo exportado o --name y/o --icon. Para volver a la original: «reset».');
    if (values.name !== undefined) {
      const result = rules.validateIdentityName(values.name);
      if (!result.ok) fail(`Nombre no válido (${result.reason}). Ver docs/IDENTITY.md.`);
      name = result.name;
    }
    if (values.icon !== undefined) {
      const path = resolve(values.icon);
      const mime = MIME[extname(path).toLowerCase()];
      if (!mime) fail('El icono debe ser PNG, JPG, WebP, GIF o SVG.');
      if (!existsSync(path)) fail(`No existe ${path}.`);
      icon = await normalizeSource(readFileSync(path), mime);
    }
  }
  mkdirSync(BRANDING_DIR, { recursive: true });
  if (icon) writeFileSync(SOURCE_ICON, icon);
  else rmSync(SOURCE_ICON, { force: true });
  writeFileSync(
    IDENTITY_JSON,
    `${JSON.stringify(
      {
        $comment: 'Identidad visible de ICARUS en las compilaciones. Cámbiala con «npm run identity» (docs/IDENTITY.md), no a mano.',
        name,
        icon: icon ? 'icon.png' : null,
      },
      null,
      2,
    )}\n`,
  );
  await sync();
}

function reset() {
  rmSync(IDENTITY_JSON, { force: true });
  rmSync(SOURCE_ICON, { force: true });
  removeGeneratedIcons();
  writeTexts(files.ORIGINAL_BUILD_IDENTITY, '#FFFFFF');
  console.log('Identidad original de ICARUS restaurada. Los datos de los usuarios no se tocan.');
}

function check() {
  const { identity, background } = readBranding();
  const problems = expectedTexts(identity, background)
    .filter((file) => file.current !== file.expected)
    .map((file) => `${file.path} no coincide con la identidad`);
  for (const path of generatedIconFiles()) {
    const present = existsSync(path);
    if (identity.icon && !present) problems.push(`falta ${path.slice(projectDir.length + 1)}`);
    if (!identity.icon && present) problems.push(`sobra ${path.slice(projectDir.length + 1)} (la identidad no tiene icono propio)`);
  }
  if (problems.length) fail(`La identidad no está aplicada:\n  ${problems.join('\n  ')}\nEjecuta «npm run identity -- sync» y guarda los cambios.`);
  console.log(identity.name || identity.icon ? `Identidad «${identity.name ?? 'original'}»${identity.icon ? ' con icono propio' : ''}: al día.` : 'Identidad original de ICARUS: al día.');
}

const [command, ...rest] = process.argv.slice(2);
switch (command) {
  case 'apply':
    await apply(rest);
    break;
  case 'sync':
    await sync();
    break;
  case 'reset':
    reset();
    break;
  case 'check':
    check();
    break;
  default:
    fail('Uso: npm run identity -- apply <icarus-identidad.json> | apply --name "Nombre" [--icon imagen] | sync | reset | check');
}
