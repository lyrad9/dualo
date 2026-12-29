package dev.lyrad.dualo.screen

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.projection.MediaProjectionConfig
import android.media.projection.MediaProjectionManager
import android.os.Build
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val ASK_SCREEN = 4747

/** "Montrer mon écran": asks Android for the screen, then leaves the work to ScreenService. */
class DualoScreenModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private var pending: Promise? = null
  private var url = ""

  override fun definition() = ModuleDefinition {
    Name("DualoScreen")
    Events("onState")

    OnCreate {
      ScreenService.listener = { state, reason -> sendEvent("onState", mapOf("state" to state, "reason" to reason)) }
    }
    OnDestroy {
      ScreenService.listener = null
    }

    Function("state") {
      ScreenService.state
    }

    /** Android shows its own question every time. Answers false when the user said no. */
    AsyncFunction("start") { address: String, promise: Promise ->
      pending?.resolve(false)
      pending = null
      url = address
      val manager = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
      // Android 14 also offers a single app: here it is always the whole screen.
      val ask = if (Build.VERSION.SDK_INT >= 34) {
        manager.createScreenCaptureIntent(MediaProjectionConfig.createConfigForDefaultDisplay())
      } else {
        manager.createScreenCaptureIntent()
      }
      appContext.throwingActivity.startActivityForResult(ask, ASK_SCREEN)
      pending = promise
    }

    OnActivityResult { _, (requestCode, resultCode, data) ->
      if (requestCode != ASK_SCREEN) return@OnActivityResult
      val promise = pending
      pending = null
      if (resultCode != Activity.RESULT_OK || data == null) {
        promise?.resolve(false)
        return@OnActivityResult
      }
      val start = Intent(context, ScreenService::class.java)
        .putExtra(ScreenService.URL, url)
        .putExtra(ScreenService.CODE, resultCode)
        .putExtra(ScreenService.DATA, data)
      ContextCompat.startForegroundService(context, start)
      promise?.resolve(true)
    }

    Function("stop") {
      ScreenService.stop()
    }
  }
}
