package expo.modules.sanscachehttp

import android.app.Activity
import android.app.Application
import android.content.Context
import android.os.Build
import android.os.Bundle
import com.facebook.react.modules.network.OkHttpClientFactory
import com.facebook.react.modules.network.OkHttpClientProvider
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener
import java.io.File
import okhttp3.OkHttpClient

/**
 * Aucune réponse réseau conservée sur le disque.
 *
 * React Native donne à son client HTTP un cache de 10 Mo (cache/http-cache),
 * où finissent les réponses lues : profil, réservations, notifications (audit
 * du 01/10/2026, ANO-023). L'appli n'en tire rien. Avant la première requête,
 * on fournit un client sans cache — mêmes réglages sinon — et on efface celui
 * qu'ont laissé les versions précédentes.
 */
class SansCacheHttpPackage : Package {
  override fun createApplicationLifecycleListeners(context: Context): List<ApplicationLifecycleListener> =
    listOf(object : ApplicationLifecycleListener {
      override fun onCreate(application: Application) {
        File(application.cacheDir, "http-cache").deleteRecursively()
        OkHttpClientProvider.setOkHttpClientFactory(object : OkHttpClientFactory {
          override fun createNewNetworkModuleClient(): OkHttpClient = OkHttpClientProvider.createClientBuilder().build()
        })
      }
    })

  /**
   * Aucune page privée dans l'aperçu des applications récentes (ANO-026) : à partir d'Android 13,
   * le système ne photographie plus l'écran pour cet aperçu. Contrairement à FLAG_SECURE, les
   * captures d'écran restent permises (on s'en sert pour garder une trace d'un échange). Avant
   * Android 13, le voile JavaScript (`CacheApercu`) reste la seule protection.
   */
  override fun createReactActivityLifecycleListeners(activityContext: Context): List<ReactActivityLifecycleListener> =
    listOf(object : ReactActivityLifecycleListener {
      override fun onCreate(activity: Activity, savedInstanceState: Bundle?) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) activity.setRecentsScreenshotEnabled(false)
      }
    })
}
