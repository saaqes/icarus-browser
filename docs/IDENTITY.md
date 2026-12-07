# Identidad de la aplicación

ICARUS permite cambiar su **identidad visible** (el nombre y el icono que ve el usuario) desde
un solo lugar: **Configuración → Apariencia → Identidad de la aplicación**. Desde ahí se puede
poner un nombre propio, subir una imagen como icono, ver una vista previa y volver a la identidad
original en cualquier momento.

La identidad visible es independiente del **nombre interno** del proyecto, que no cambia nunca
(ver [Lo que no cambia nunca](#lo-que-no-cambia-nunca)). Por eso cambiarla o restaurarla no
mueve ni borra perfiles, historial, contraseñas, favoritos ni ningún otro dato.

## Tres capas

El nombre y el icono que se muestran salen de tres capas. Cada una sustituye a la anterior, y
el nombre y el icono se resuelven por separado: se puede personalizar solo el nombre, solo el
icono o los dos.

| Capa | Dónde se elige | Qué aporta |
| --- | --- | --- |
| 1. Estilo | Apariencia → Icono de la aplicación | Las tres variantes de siempre: ICARUS Browser, ICARUS Esencial y ICARUS Panorama, cada una con su icono (`build/icons/icarus.svg`, `esencial.svg`, `panorama.svg`). |
| 2. Identidad de compilación | `branding/identity.json` + `branding/icon.png` (con `npm run identity`) | El nombre y el icono con los que se compilan los instaladores y las apps móviles. Si existe, es la identidad «original» de esa instalación. |
| 3. Identidad personalizada | Apariencia → Identidad de la aplicación (escritorio) | El nombre y el icono que el usuario elige en la aplicación. Gana a las otras dos. |

Las variantes de los estilos y su selector siguen funcionando igual mientras no haya un icono
propio. Cuando lo hay (de la capa 2 o 3), el selector de variantes se muestra deshabilitado con
una nota que lo explica, y vuelve a estar activo al restaurar el icono original.

## Qué cambia ahora y qué al compilar

Algunos sistemas no permiten cambiar el nombre o el icono de una aplicación instalada mientras
está abierta. ICARUS no lo intenta: cambia al momento lo que el sistema permite y deja el resto
para la siguiente compilación o instalación.

**Cambia al momento (escritorio):**

- El título y el icono de la ventana y de la barra de tareas.
- El icono del Dock de macOS y los elementos del menú de la aplicación («Acerca de…», «Ocultar…»,
  «Salir de…») y el panel «Acerca de».
- El icono de los accesos directos de Windows (escritorio y menú Inicio) de una copia instalada.
- El nombre dentro de ICARUS (página de inicio, Acerca de, Actualizaciones).

**Cambia en la próxima compilación o instalación:**

- Windows: el nombre de los accesos directos y del menú Inicio, el nombre en «Aplicaciones
  instaladas» y el icono del instalador y del desinstalador.
- macOS: el nombre bajo el icono del Dock y en la barra de menús (`CFBundleName`,
  `CFBundleDisplayName`), el icono del `.app` y el título del `.dmg`.
- Linux: el nombre y el icono del lanzador (`.desktop`).
- Android: el nombre bajo el icono (`app_name`) y el icono adaptable.
- iPhone: el nombre bajo el icono (`CFBundleDisplayName`) y el icono (`AppIcon-Identidad`).

En la versión web solo cambian el título de la pestaña y el nombre dentro de ICARUS.

## Llevar la identidad a una compilación

1. En **Apariencia → Identidad de la aplicación**, pon el nombre y sube el icono.
2. Pulsa **Exportar identidad para compilar**. Se guarda `icarus-identidad.json`.
3. En el repositorio:

   ```bash
   npm run build:electron                              # el script comparte las reglas de la app
   npm run identity -- apply icarus-identidad.json
   ```

4. Revisa los cambios con `git diff` y súbelos. Las compilaciones siguientes (escritorio, Android
   e iPhone) salen con esa identidad.

También se puede aplicar sin pasar por la aplicación:

```bash
npm run identity -- apply --name "Nova" --icon logo.png   # nombre e icono
npm run identity -- apply --name "Nova"                   # solo el nombre
npm run identity -- sync                                  # regenera todo a partir de branding/
npm run identity -- reset                                 # vuelve a la identidad original de ICARUS
npm run identity -- check                                 # comprueba que todo está al día (lo ejecuta la CI)
```

Con `apply` la identidad se sustituye entera: lo que no se indique vuelve al original. El
resultado se guarda en `branding/identity.json` y `branding/icon.png`; no edites a mano los
archivos generados, porque `check` (y la CI) detecta cualquier diferencia.

### Archivos que toca el script

| Plataforma | Archivos |
| --- | --- |
| Escritorio | `electron-builder.yml` (anclas `&identityName`, `&identityIco`, `&identityPng` y título del `.dmg`), `build/icons/identidad.png` (1024 px) y `build/icons/identidad.ico` |
| Android | `res/values/strings.xml` (`app_name`), `res/values/identity.xml`, `res/mipmap-anydpi-v26/ic_launcher*.xml` y `res/mipmap-*/ic_launcher_identidad_foreground.png` |
| iPhone | `mobile/ios/App/project.yml` (`CFBundleDisplayName`, `ICARUSCustomIdentity`, `ASSETCATALOG_COMPILER_APPICON_NAME`) y `Assets.xcassets/AppIcon-Identidad.appiconset` |

Con la identidad original, el script deja estos archivos exactamente como están en el
repositorio y borra los iconos generados.

### Formatos y resoluciones

La imagen se convierte a todo lo que necesita cada plataforma:

- **Origen:** PNG, JPG, WebP, GIF o SVG de hasta 15 MB y al menos 32 px. Se ajusta entera (sin
  recortar) a un cuadrado transparente de 1024 px. Lo ideal es una imagen cuadrada de 512 px o
  más; el script avisa si es más pequeña.
- **Windows:** `.ico` con PNG de 16, 24, 32, 48, 64, 128 y 256 px.
- **macOS y Linux:** PNG de 1024 px (electron-builder genera el `.icns` y los tamaños del lanzador).
- **Android:** icono adaptable. La imagen va en la zona segura (66 de 108 dp) en las cinco
  densidades (108, 162, 216, 324 y 432 px) y el fondo es el color medio del borde de la imagen,
  para que no aparezca un recuadro de otro color al recortar la máscara del lanzador.
- **iPhone:** PNG opaco (sin canal alfa, como exige la App Store) de 1024 px sobre ese mismo
  color de fondo.

En la aplicación de escritorio, el icono subido se guarda en la carpeta de datos
(`identidad/icono-<hash>.png` y `.ico`). El nombre del archivo cambia con cada imagen para que
Windows no siga mostrando la anterior desde su caché de iconos.

## Apps móviles

Las apps de Android e iPhone son nativas y no tienen el panel de Apariencia de escritorio: su
identidad se elige al compilar con `npm run identity`. Si se compilan con una identidad propia:

- Su nombre e icono sustituyen a las tres variantes, y en Ajustes, en lugar del selector de
  variantes, se ve la identidad de la compilación.
- Si el usuario había elegido otra variante antes de actualizar, la app vuelve al icono principal
  al abrirse, para que se vea el icono de la nueva identidad.
- Sin identidad propia, el selector de variantes funciona como siempre.

## Restaurar la identidad original

- **En la aplicación:** Apariencia → **Restaurar identidad original**. Vuelven el nombre y el icono
  originales (los del estilo o los de la compilación) y se borran las imágenes subidas. También se
  puede restaurar solo el nombre o solo el icono con «Usar el nombre original» y «Usar el icono
  original».
- **En las compilaciones:** `npm run identity -- reset`.

Restaurar no toca ningún otro dato.

## Lo que no cambia nunca

Para que las actualizaciones sigan llegando y los datos no se muevan, estos nombres internos son
siempre los mismos, tenga la aplicación el nombre visible que tenga:

- `productName: ICARUS Browser`: nombre del ejecutable, carpeta de datos (`%APPDATA%\ICARUS
  Browser`, `~/Library/Application Support/ICARUS Browser`, `~/.config/ICARUS Browser`),
  desinstalador, nombre del `.app` que usa el actualizador y clave de cifrado de las cookies
  («ICARUS Browser Safe Storage»).
- `appId` y `applicationId`: `io.github.saaqes.icarusbrowser`.
- iPhone: `PRODUCT_NAME: ICARUS` y el identificador del paquete.
- Los nombres de los archivos que se publican (`ICARUS-Browser-…`).

La carpeta de datos queda fijada a ese nombre interno al arrancar, así que ni un nombre visible
distinto ni una identidad de compilación pueden hacer que la aplicación empiece con un perfil
vacío.

## Nombres permitidos

- Entre 1 y 40 caracteres. Los espacios de más se recortan.
- Sin los caracteres `\ / : * ? " < > | $ { }`, la comilla invertida ni caracteres de control, y
  sin empezar ni acabar en punto (se usa como nombre de archivo de los accesos directos).
- No puede ser un nombre reservado de Windows (`CON`, `PRN`, `AUX`, `NUL`, `COM1`…, `LPT1`…).
- **No puede ser el nombre de otro navegador ni de su fabricante** (Google, Chrome, Chromium,
  Microsoft, Edge, Firefox, Mozilla, Safari, Opera, Brave, Vivaldi, Internet Explorer, DuckDuckGo,
  Tor Browser, Samsung Internet, Yandex). ICARUS no se presenta como otro navegador. Lo mismo vale
  para el icono: usa una imagen propia, no el logotipo de otro producto.

Las mismas reglas se aplican en la aplicación, en el proceso principal y en el script de
compilación (`src/services/identity/rules.ts`).

## Dónde está el código

| Parte | Archivo |
| --- | --- |
| Reglas compartidas (nombre, archivo exportado) | `src/services/identity/rules.ts` |
| Conversión a `.ico` | `src/services/identity/ico.ts` |
| Cambios en los archivos de compilación | `src/services/identity/buildFiles.ts` |
| Guardado y preparación del icono en la interfaz | `src/services/identity/store.ts` |
| Panel de Apariencia | `src/components/Customize/IdentityControl.tsx` |
| Identidad efectiva en la interfaz | `src/hooks/useAppIdentity.ts` |
| Proceso principal (ventana, Dock, accesos directos) | `electron/main/branding.ts` y `electron/main/main.ts` |
| Script de compilación | `scripts/identity.mjs` |
| Android | `LauncherIcons.kt`, `SettingsActivity.kt` y `res/values/identity.xml` |
| iPhone | `AppIcon.swift`, `SettingsView.swift` y `project.yml` |
