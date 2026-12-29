package dev.lyrad.dualo.screen

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Point
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.SystemClock
import android.util.Log
import android.view.Display
import androidx.core.app.NotificationCompat
import androidx.core.content.IntentCompat
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString.Companion.toByteString
import java.nio.ByteBuffer
import java.util.concurrent.TimeUnit

/**
 * Films the screen and sends it to the PC (agent/src/screen.ts), even when another app is in front.
 * Each message = time in milliseconds (4 bytes) + one H.264 picture. Everything runs on one thread.
 *
 * A still screen gives no picture: whenever the PC needs a complete one (link just opened, or
 * pictures dropped because the Wi-Fi was too slow), the encoder is started again, which redraws it.
 */
class ScreenService : Service() {
  companion object {
    const val URL = "url"
    const val CODE = "code"
    const val DATA = "data"
    private const val STOP = "dev.lyrad.dualo.screen.STOP"
    private const val CHANNEL = "dualo-screen"
    private const val NOTIFICATION = 4747
    private const val LOG = "DualoScreen"

    /** off, connecting (also after a cut), live */
    @Volatile var state = "off"
      private set
    @Volatile var listener: ((String, String) -> Unit)? = null
    @Volatile private var running: ScreenService? = null

    fun stop() {
      running?.let { s -> s.handler.post { s.finish("") } }
    }
  }

  private lateinit var thread: HandlerThread
  private lateinit var handler: Handler
  private lateinit var displays: DisplayManager
  private var projection: MediaProjection? = null
  private var virtual: VirtualDisplay? = null
  private var encoder: ScreenEncoder? = null
  private var size = Point()

  private val http = OkHttpClient.Builder()
    .connectTimeout(6, TimeUnit.SECONDS)
    .pingInterval(6, TimeUnit.SECONDS)
    .build()
  private var url = ""
  private var line: WebSocket? = null
  private var open = false
  private var everOpen = false
  private var giveUpAt = 0L

  private var top = 0
  private var bitrate = 0
  private var calmSince = 0L
  private var startedAt = 0L
  private var needKey = true
  private var firstPts = -1L
  private var finished = false

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    thread = HandlerThread("dualo-screen").apply { start() }
    handler = Handler(thread.looper)
    displays = getSystemService(Context.DISPLAY_SERVICE) as DisplayManager
    running = this
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == STOP) {
      handler.post { finish("") }
      return START_NOT_STICKY
    }
    // Android gives a few seconds to show the notification, and wants it before the screen is taken.
    try {
      if (Build.VERSION.SDK_INT >= 29) {
        startForeground(NOTIFICATION, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
      } else {
        startForeground(NOTIFICATION, notification())
      }
    } catch (e: RuntimeException) {
      Log.w(LOG, "startForeground", e)
      handler.post { finish("error") }
      return START_NOT_STICKY
    }
    val address = intent?.getStringExtra(URL)
    val code = intent?.getIntExtra(CODE, 0) ?: 0
    val data = intent?.let { IntentCompat.getParcelableExtra(it, DATA, Intent::class.java) }
    handler.post {
      if (address == null || data == null) finish("error") else begin(address, code, data)
    }
    return START_NOT_STICKY
  }

  private fun begin(address: String, code: Int, data: Intent) {
    if (finished) return
    release() // asked again while it was running
    url = address
    top = if (address.startsWith("wss:")) 2_500_000 else 8_000_000 // through the Internet: less
    bitrate = top / 2
    everOpen = false
    try {
      val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
      val taken = manager.getMediaProjection(code, data) ?: return finish("error")
      projection = taken
      taken.registerCallback(object : MediaProjection.Callback() {
        // Stopped from Android's own button, or by the lock screen.
        override fun onStop() {
          if (projection === taken) finish("system")
        }
      }, handler)
      displays.registerDisplayListener(turned, handler)
    } catch (e: RuntimeException) {
      Log.w(LOG, "projection", e)
      return finish("error")
    }
    giveUpAt = SystemClock.elapsedRealtime() + 12_000
    tell("connecting")
    connect()
    handler.removeCallbacks(watch)
    handler.postDelayed(watch, 500)
  }

  // ---------- the picture ----------

  private fun screenSize(): Point {
    val p = Point()
    @Suppress("DEPRECATION")
    displays.getDisplay(Display.DEFAULT_DISPLAY).getRealSize(p)
    return p
  }

  private val turned = object : DisplayManager.DisplayListener {
    override fun onDisplayAdded(id: Int) {}
    override fun onDisplayRemoved(id: Int) {}
    override fun onDisplayChanged(id: Int) {
      if (id == Display.DEFAULT_DISPLAY && encoder != null && screenSize() != size) film()
    }
  }

  /** (Re)start the encoder at the size the screen has now: its first picture is a complete one. */
  private fun film() {
    val taken = projection ?: return
    encoder?.close()
    encoder = null
    needKey = true
    startedAt = SystemClock.elapsedRealtime()
    try {
      size = screenSize()
      val next = ScreenEncoder(size.x, size.y, bitrate, handler, ::send) { finish("error") }
      encoder = next
      val v = virtual
      if (v == null) {
        // Only one per permission since Android 14: it is kept, and resized when the phone turns.
        virtual = taken.createVirtualDisplay("Dualo", next.width, next.height, resources.displayMetrics.densityDpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, next.surface, null, handler)
      } else {
        v.resize(next.width, next.height, resources.displayMetrics.densityDpi)
        v.surface = next.surface
      }
    } catch (e: Exception) {
      Log.w(LOG, "film", e)
      finish("error")
    }
  }

  private fun send(picture: ByteArray, key: Boolean, ptsUs: Long) {
    val to = line ?: return
    if (!open || (needKey && !key)) return
    // More than 0.7 s waiting to leave: drop everything, and start again from a complete picture.
    if (!needKey && to.queueSize() > bitrate / 8 * 7 / 10) {
      needKey = true
      calmSince = SystemClock.elapsedRealtime()
      bitrate = maxOf(700_000, bitrate * 6 / 10)
      return
    }
    needKey = false
    if (firstPts < 0) firstPts = ptsUs
    val message = ByteBuffer.allocate(4 + picture.size)
    message.putInt(((ptsUs - firstPts) / 1000).toInt()).put(picture)
    to.send(message.array().toByteString())
  }

  private val watch = object : Runnable {
    override fun run() {
      val now = SystemClock.elapsedRealtime()
      if (open) {
        val waiting = line?.queueSize() ?: 0
        if (needKey) {
          if (now - startedAt > 1500 && waiting < bitrate / 40) film()
        } else if (now - calmSince > 8000 && bitrate < top) {
          calmSince = now
          bitrate = minOf(top, bitrate * 5 / 4)
          encoder?.setBitrate(bitrate)
        }
      }
      handler.postDelayed(this, 500)
    }
  }

  // ---------- the link ----------

  private fun connect() {
    if (finished) return
    val request = try {
      Request.Builder().url(url).build()
    } catch (e: IllegalArgumentException) {
      return finish("error")
    }
    line = http.newWebSocket(request, object : WebSocketListener() {
      private fun mine(ws: WebSocket, what: () -> Unit) = handler.post { if (line === ws && !finished) what() }

      override fun onOpen(webSocket: WebSocket, response: Response) {
        mine(webSocket) {
          open = true
          everOpen = true
          calmSince = SystemClock.elapsedRealtime()
          tell("live")
          film()
        }
      }

      override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
        webSocket.close(1000, null)
        mine(webSocket) {
          when (code) {
            4000 -> finish("other")
            4001 -> finish("pc")
            else -> lost()
          }
        }
      }

      override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
        val refused = response?.code == 401
        mine(webSocket) { if (refused) finish("refused") else lost() }
      }
    })
  }

  /** The Wi-Fi cut, or the PC restarted: the permission is still good, so try again for a minute. */
  private fun lost() {
    val now = SystemClock.elapsedRealtime()
    if (open) giveUpAt = now + 60_000
    open = false
    line?.cancel()
    line = null
    if (now > giveUpAt) return finish(if (everOpen) "lost" else "unreachable")
    tell("connecting")
    handler.postDelayed({ if (line == null) connect() }, 1500)
  }

  // ---------- the end ----------

  private fun tell(what: String, reason: String = "") {
    state = what
    listener?.invoke(what, reason)
  }

  private fun release() {
    open = false
    line?.close(1000, null)
    line = null
    displays.unregisterDisplayListener(turned)
    virtual?.release()
    virtual = null
    encoder?.close()
    encoder = null
    val taken = projection
    projection = null
    taken?.stop()
    firstPts = -1
  }

  private fun finish(reason: String) {
    if (finished) return
    finished = true
    if (running === this) running = null
    handler.removeCallbacksAndMessages(null)
    release()
    tell("off", reason)
    @Suppress("DEPRECATION")
    stopForeground(true)
    stopSelf()
  }

  override fun onDestroy() {
    if (Thread.currentThread() !== thread) handler.post { finish("system") }
    thread.quitSafely()
    http.dispatcher.executorService.shutdown()
    super.onDestroy()
  }

  private fun notification(): Notification {
    if (Build.VERSION.SDK_INT >= 26) {
      val channel = NotificationChannel(CHANNEL, "Écran montré au PC", NotificationManager.IMPORTANCE_LOW)
      (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(channel)
    }
    val stop = PendingIntent.getService(this, 1, Intent(this, ScreenService::class.java).setAction(STOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    val back = packageManager.getLaunchIntentForPackage(packageName)?.let { PendingIntent.getActivity(this, 2, it, PendingIntent.FLAG_IMMUTABLE) }
    return NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(R.drawable.dualo_screen)
      .setColor(0xFF2E5BFF.toInt())
      .setContentTitle("Ton PC voit ton écran")
      .setContentText("Dualo envoie ton écran à ton PC.")
      .setContentIntent(back)
      .setOngoing(true)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .addAction(0, "Arrêter", stop)
      .build()
  }
}
