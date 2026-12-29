package dev.lyrad.dualo.screen

import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.util.Log
import android.view.Surface

private const val TYPE = MediaFormat.MIMETYPE_VIDEO_AVC
private const val FPS = 30

/** The phone's own H.264 encoder: what is drawn on `surface` comes out of `picture`, on the handler's thread. */
class ScreenEncoder(
  screenWidth: Int,
  screenHeight: Int,
  bitrate: Int,
  handler: Handler,
  private val picture: (data: ByteArray, key: Boolean, ptsUs: Long) -> Unit,
  private val broken: () -> Unit,
) {
  val surface: Surface
  val width: Int
  val height: Int
  private val codec: MediaCodec = MediaCodec.createEncoderByType(TYPE)
  private var closed = false
  /** SPS and PPS, repeated before each complete picture: the PC can then start from any of them. */
  private var header = ByteArray(0)

  init {
    try {
      val able = codec.codecInfo.getCapabilitiesForType(TYPE).videoCapabilities
        ?: throw IllegalStateException("no video encoder")
      val fitted = listOf(1920, 1600, 1280, 960).firstNotNullOfOrNull { longest ->
        val scale = minOf(1.0, longest.toDouble() / maxOf(screenWidth, screenHeight))
        val w = down(screenWidth * scale, able.widthAlignment)
        val h = down(screenHeight * scale, able.heightAlignment)
        if (able.areSizeAndRateSupported(w, h, FPS.toDouble())) w to h else null
      } ?: (down(screenWidth * 0.4, 16) to down(screenHeight * 0.4, 16))
      width = fitted.first
      height = fitted.second

      val format = MediaFormat.createVideoFormat(TYPE, width, height).apply {
        setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface)
        setInteger(MediaFormat.KEY_BIT_RATE, bitrate)
        setInteger(MediaFormat.KEY_FRAME_RATE, FPS)
        setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 5)
        setLong(MediaFormat.KEY_REPEAT_PREVIOUS_FRAME_AFTER, 100_000) // sharpens a screen that stopped moving
        setInteger(MediaFormat.KEY_PRIORITY, 0)
        if (Build.VERSION.SDK_INT >= 29) setFloat(MediaFormat.KEY_MAX_FPS_TO_ENCODER, FPS.toFloat())
      }
      codec.setCallback(object : MediaCodec.Callback() {
        override fun onInputBufferAvailable(codec: MediaCodec, index: Int) {}

        override fun onOutputBufferAvailable(codec: MediaCodec, index: Int, info: MediaCodec.BufferInfo) {
          if (closed) return
          try {
            val data = ByteArray(info.size)
            codec.getOutputBuffer(index)?.apply {
              position(info.offset)
              limit(info.offset + info.size)
              get(data)
            }
            codec.releaseOutputBuffer(index, false)
            if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0) {
              header = data
            } else if (data.isNotEmpty()) {
              val key = info.flags and MediaCodec.BUFFER_FLAG_KEY_FRAME != 0
              picture(if (key) header + data else data, key, info.presentationTimeUs)
            }
          } catch (e: IllegalStateException) {
            if (!closed) broken()
          }
        }

        override fun onOutputFormatChanged(codec: MediaCodec, format: MediaFormat) {
          if (header.isNotEmpty()) return
          for (part in listOf("csd-0", "csd-1")) {
            val b = format.getByteBuffer(part)?.duplicate() ?: continue
            header += ByteArray(b.remaining()).also { b.get(it) }
          }
        }

        override fun onError(codec: MediaCodec, e: MediaCodec.CodecException) {
          Log.w("DualoScreen", "encoder", e)
          if (!closed) broken()
        }
      }, handler)
      codec.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
      surface = codec.createInputSurface()
      codec.start()
    } catch (e: Exception) {
      codec.release()
      throw e
    }
  }

  private fun down(value: Double, step: Int) = maxOf(step, value.toInt() / step * step).let { it - it % 2 }

  fun setBitrate(value: Int) {
    try {
      codec.setParameters(Bundle().apply { putInt(MediaCodec.PARAMETER_KEY_VIDEO_BITRATE, value) })
    } catch (e: IllegalStateException) {
      Log.w("DualoScreen", "bitrate", e)
    }
  }

  fun close() {
    if (closed) return
    closed = true
    try {
      codec.stop()
    } catch (e: IllegalStateException) {
      Log.w("DualoScreen", "stop", e)
    }
    codec.release()
    surface.release()
  }
}
