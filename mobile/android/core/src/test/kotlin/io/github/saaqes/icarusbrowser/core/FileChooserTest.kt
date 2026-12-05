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
    fun `una extension xml se convierte a sus dos MIME, para que no salga en gris`() {
        // La causa del error: el createIntent() de WebView dejaba «.xml» como tipo y el picker no lo reconocía.
        assertEquals(listOf("text/xml", "application/xml"), resolve(listOf(".xml")))
        // Mayúsculas y palabra suelta se tratan igual.
        assertEquals(listOf("text/xml", "application/xml"), resolve(listOf(".XML")))
        assertEquals(listOf("text/xml", "application/xml"), resolve(listOf("xml")))
    }

    @Test
    fun `un MIME de XML añade su equivalente en ambos sentidos`() {
        assertEquals(listOf("application/xml", "text/xml"), resolve(listOf("application/xml")))
        assertEquals(listOf("text/xml", "application/xml"), resolve(listOf("text/xml")))
    }

    @Test
    fun `se combinan extensiones, MIME y comodines sin duplicar`() {
        assertEquals(
            listOf("text/xml", "application/xml", "application/pdf", "image/*"),
            resolve(listOf(".xml", "application/pdf", "image/*")),
        )
        // Varios tokens en una sola cadena separada por comas (como llega de algunos WebView).
        assertEquals(
            listOf("text/xml", "application/xml"),
            resolve(listOf(".xml, application/xml , text/xml")),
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
        assertEquals(emptyList(), resolve(listOf(".xml", ".desconocida")))
    }
}
