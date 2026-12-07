package io.github.saaqes.icarusbrowser

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import io.github.saaqes.icarusbrowser.core.ThemeId

/**
 * Icono y nombre del lanzador según el estilo: cada estilo tiene un alias de MainActivity
 * en AndroidManifest.xml (ICARUS, ICARUS Esencial e ICARUS Panorama, con su icono) y solo
 * uno está activo. El alias activo determina el icono visible.
 *
 * Android no permite cambiar el icono de otra forma. Algunos lanzadores tardan unos
 * segundos en mostrar el nuevo o quitan el acceso de la pantalla de inicio del anterior
 * (queda en el cajón de aplicaciones).
 *
 * Si la app se compiló con una identidad personalizada (scripts/identity.mjs, docs/IDENTITY.md),
 * el alias de ICARUS lleva su nombre e icono y es el único activo, sea cual sea el estilo.
 */
object LauncherIcons {
    /** Compilada con identidad personalizada (res/values/identity.xml). */
    fun customIdentity(context: Context): Boolean = context.resources.getBoolean(R.bool.custom_identity)

    private val ALIASES = mapOf(ThemeId.ICARUS to "LauncherIcarus", ThemeId.ESSENTIAL to "LauncherEsencial", ThemeId.PANORAMA to "LauncherPanorama")

    /** Los alias están en el paquete de las clases (namespace), no en el applicationId. */
    private fun component(context: Context, theme: ThemeId) =
        ComponentName(context.packageName, "${MainActivity::class.java.name.substringBeforeLast('.')}.${ALIASES.getValue(theme)}")

    /** Activo según el sistema o, si nunca se cambió, según el manifiesto de la compilación. */
    private fun isEnabled(manager: PackageManager, component: ComponentName, enabledByDefault: Boolean) = when (manager.getComponentEnabledSetting(component)) {
        PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
        PackageManager.COMPONENT_ENABLED_STATE_DEFAULT -> enabledByDefault
        else -> false
    }

    /** Primero activa el del estilo y después desactiva los demás: nunca se queda sin icono. */
    fun apply(context: Context, requested: ThemeId) {
        val defaultTheme = if (customIdentity(context)) ThemeId.ICARUS else ThemeId.ESSENTIAL
        val theme = if (customIdentity(context)) ThemeId.ICARUS else requested
        val manager = context.packageManager
        val wanted = component(context, theme)
        if (!isEnabled(manager, wanted, theme == defaultTheme)) {
            manager.setComponentEnabledSetting(wanted, PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP)
        }
        for (other in ThemeId.entries) {
            if (other == theme) continue
            val alias = component(context, other)
            if (isEnabled(manager, alias, other == defaultTheme)) {
                manager.setComponentEnabledSetting(alias, PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP)
            }
        }
    }
}
