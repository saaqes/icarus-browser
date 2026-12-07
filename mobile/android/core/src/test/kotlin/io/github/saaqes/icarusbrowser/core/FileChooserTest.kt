package io.github.saaqes.icarusbrowser.core

import kotlin.test.Test
import kotlin.test.assertEquals

class FileChooserTest {
    // Imita android.webkit.MimeTypeMap para las extensiones habituales.
    private val mimeByExtension = mapOf(
        "xml" to "text/xml",
        "pdf" to "application/pdf",
        "json" to "application/json",
        "zip" to "application/zip",
        "txt" to "text/plain",
        "png" to "image/png",
        "csv" to "text/csv",
    )

    private fun resolve(accept: List<String>) =
        FileChooser.resolveAcceptTypes(accept) { ext -> mimeByExtension[ext.lowercase()] }

    @Test
    fun `XML abre todos los archivos aunque el proveedor declare un MIME distinto`() {
        for (accept in listOf(".xml", ".XML", "xml", "application/xml", "text/xml", "application/x-xml",
            "text/x-xml", "application/xml; charset=utf-8")) {
            assertEquals(emptyList(), resolve(listOf(accept)), "accept=$accept")
        }
        assertEquals(emptyList(), FileChooser.resolveAcceptTypes(listOf(".xml")) { null })
    }

    @Test
    fun `XML en un accept mixto tampoco queda oculto`() {
        assertEquals(emptyList(), resolve(listOf("image/*", ".xml", "application/pdf")))
        assertEquals(emptyList(), resolve(listOf(".pdf, application/xml, .zip")))
    }

    @Test
    fun `se combinan extensiones MIME y comodines sin duplicar`() {
        assertEquals(
            listOf("application/pdf", "image/*", "application/zip"),
            resolve(listOf(".pdf, image/*", "application/pdf", ".ZIP")),
        )
    }

    @Test
    fun `se mantienen PDF, TXT, JSON, ZIP e imagenes`() {
        assertEquals(listOf("application/pdf"), resolve(listOf(".pdf")))
        assertEquals(listOf("text/plain"), resolve(listOf(".txt")))
        assertEquals(listOf("application/json", "text/json"), resolve(listOf(".json")))
        assertEquals(listOf("application/zip"), resolve(listOf(".zip")))
        assertEquals(listOf("image/png"), resolve(listOf("image/png")))
        assertEquals(listOf("image/*"), resolve(listOf("image/*")))
    }

    @Test
    fun `sin accept, con comodin total o con una extension desconocida no se filtra`() {
        assertEquals(emptyList(), resolve(emptyList()))
        assertEquals(emptyList(), resolve(listOf("")))
        assertEquals(emptyList(), resolve(listOf("*/*")))
        // Una extensión que el sistema no reconoce: mejor mostrar todo que dejarlo todo en gris.
        assertEquals(emptyList(), resolve(listOf(".desconocida")))
        // Si una desconocida viene junto a otras válidas, se opta por no filtrar para no bloquearla.
        assertEquals(emptyList(), resolve(listOf(".pdf", ".desconocida")))
    }
}
