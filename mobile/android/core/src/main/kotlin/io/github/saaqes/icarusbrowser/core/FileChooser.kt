package io.github.saaqes.icarusbrowser.core

/**
 * Convierte el atributo `accept` de un `<input type="file">` en tipos MIME reales para el
 * selector de archivos de Android (`WebChromeClient.onShowFileChooser`).
 *
 * El `createIntent()` que ofrece WebView pasa los tokens de `accept` tal cual, así que una
 * extensión como `.xml` llega al selector como «tipo MIME» `.xml`, que no es válido: el picker
 * no reconoce ningún archivo y los muestra en gris. En PC no ocurre porque Chromium resuelve
 * los MIME por su cuenta. Aquí hacemos lo mismo: cada extensión (`.xml`) se traduce a su MIME
 * real y, para los tipos que distintos proveedores etiquetan de más de una forma (XML como
 * `text/xml` o `application/xml`), se añaden los equivalentes para que el archivo no salga en gris.
 *
 * Es lógica pura (sin dependencias de Android) para poder probarla con JUnit; `MainActivity` le
 * pasa `MimeTypeMap.getSingleton()::getMimeTypeFromExtension` como resolución de extensiones.
 */
object FileChooser {
    /**
     * Tipos MIME con los que distintos proveedores de Android etiquetan el mismo contenido.
     * Si la página acepta uno, también aceptamos su equivalente: así un .xml reportado como
     * `application/xml` no queda deshabilitado cuando la página pidió `text/xml`, y al revés.
     */
    private val EQUIVALENTS: Map<String, List<String>> = buildMap {
        fun pair(a: String, b: String) {
            put(a, listOf(b))
            put(b, listOf(a))
        }
        pair("text/xml", "application/xml")
        pair("application/json", "text/json")
        pair("text/csv", "text/comma-separated-values")
        pair("application/xhtml+xml", "text/html")
    }

    /**
     * `accept` → lista de MIME para `Intent.EXTRA_MIME_TYPES`. Acepta MIME (`application/xml`),
     * comodines (`image/` con asterisco) y extensiones (`.xml`, o `xml` suelto). Varios tokens pueden venir en
     * una sola cadena separados por comas.
     *
     * Devuelve **lista vacía = sin filtro** (cualquier archivo). Se usa ese comportamiento seguro
     * cuando la página no pide nada, pide el comodín de todos los tipos, o usa una extensión que el sistema no reconoce:
     * más vale mostrar todos los archivos que dejarlos todos en gris.
     *
     * @param resolveExtension convierte una extensión sin punto (`"xml"`) a su MIME, o null.
     */
    fun resolveAcceptTypes(acceptTypes: List<String>, resolveExtension: (String) -> String?): List<String> {
        val tokens = acceptTypes.flatMap { it.split(',') }.map { it.trim() }.filter { it.isNotEmpty() }
        if (tokens.isEmpty()) return emptyList()
        val out = LinkedHashSet<String>()
        for (raw in tokens) {
            val token = raw.lowercase()
            when {
                // Comodín total: sin filtro, cualquier archivo.
                token == "*/*" || token == "*" -> return emptyList()
                // Extensión explícita: «.xml».
                token.startsWith(".") -> add(out, resolveExtension(token.substring(1)) ?: return emptyList())
                // Tipo MIME, incluidos los comodines como «image/*».
                token.contains('/') -> add(out, token)
                // Palabra suelta («xml», «pdf»): se trata como extensión.
                else -> add(out, resolveExtension(token) ?: return emptyList())
            }
        }
        return out.toList()
    }

    private fun add(out: MutableSet<String>, mime: String) {
        out.add(mime)
        EQUIVALENTS[mime]?.forEach(out::add)
    }
}
