package io.github.saaqes.icarusbrowser.core

/** Traduce el `accept` de un formulario a filtros MIME del selector de Android. */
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
        pair("application/json", "text/json")
        pair("text/csv", "text/comma-separated-values")
        pair("application/xhtml+xml", "text/html")
    }

    /**
     * Devuelve los MIME para EXTRA_MIME_TYPES. Una lista vacía indica que el selector debe
     * mostrar todos los archivos. Los proveedores filtran por el MIME que declaran y Android
     * no ofrece un filtro por nombre: incluso un .xml válido puede figurar como texto plano,
     * binario o con el tipo de su contenido. Para XML se deja la validación al formulario.
     */
    fun resolveAcceptTypes(acceptTypes: List<String>, resolveExtension: (String) -> String?): List<String> {
        val tokens = acceptTypes.flatMap { it.split(',') }
        val out = linkedSetOf<String>()
        for (raw in tokens) {
            val token = raw.trim().lowercase()
            if (token.isEmpty()) continue

            val mime = when {
                token == "*" || token == "*/*" -> return emptyList()
                '/' in token -> token.substringBefore(';').trimEnd()
                token.removePrefix(".") == "xml" -> return emptyList()
                else -> resolveExtension(token.removePrefix(".")) ?: return emptyList()
            }
            if (mime in XML_TYPES) return emptyList()
            out.add(mime)
            EQUIVALENTS[mime]?.let(out::addAll)
        }
        return out.toList()
    }

    private val XML_TYPES = setOf("application/xml", "text/xml", "application/x-xml", "text/x-xml")
}
