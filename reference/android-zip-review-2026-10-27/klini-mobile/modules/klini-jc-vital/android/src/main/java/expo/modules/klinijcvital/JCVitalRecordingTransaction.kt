package expo.modules.klinijcvital

/** Control frames only. No native SDK parser or medical sample is involved. */
internal object JCVitalRecordingCodec {
  fun parse(bytes: ByteArray): Map<String, Any>? {
    if (bytes.isEmpty() || bytes.size > 512) return null
    fun byte(index: Int) = bytes[index].toInt() and 0xff
    if (byte(0) == 0x2A) return mapOf("operation" to "set")
    if (byte(0) != 0x2B || bytes.size < 10) return null
    val dataType = byte(9)
    val mode = byte(1)
    if (dataType !in 1..3 || mode !in 0..2 || (byte(6) and 0x80) != 0) return null
    val times = (2..5).map { index ->
      val raw = byte(index)
      if ((raw and 15) > 9 || (raw shr 4) > 9) return null
      val value = (raw shr 4) * 10 + (raw and 15)
      if (value > if (index % 2 == 0) 23 else 59) return null
      value
    }
    val start = "%02d:%02d".format(java.util.Locale.US, times[0], times[1])
    val end = "%02d:%02d".format(java.util.Locale.US, times[2], times[3])
    return mapOf("operation" to "get", "dataType" to dataType, "settings" to mapOf(
      "mode" to mode, "intervalMinutes" to (byte(7) or (byte(8) shl 8)),
      "startTime" to start, "endTime" to end, "weekMask" to byte(6)
    ))
  }
}

internal data class JCVitalRecordingFailure(val code: String, val message: String)

/** A single serialized, bounded settings transaction. Never disconnects BLE. */
internal class JCVitalRecordingTransaction(
  private val send: (ByteArray) -> Unit,
  private val readCommand: (Int) -> ByteArray?,
  private val setCommand: (Int, Int) -> ByteArray?,
  private val schedule: (Long, () -> Unit) -> (() -> Unit),
  private val completion: (Map<String, Any>?, JCVitalRecordingFailure?) -> Unit
) {
  private var started = false
  private var finished = false
  private var setting = false
  private var currentType = 1
  private var expectedMinutes: Int? = null
  private var writeAcknowledged = false
  private var pendingResponse: Map<String, Any>? = null
  private var cancelTimer: (() -> Unit)? = null
  private var timerGeneration = 0
  private var mayHaveChangedDevice = false
  private val values = linkedMapOf<String, Any>()

  fun startRead() = start(null)
  fun startSet(minutes: Int) {
    if (minutes !in setOf(5, 15, 30, 60)) {
      fail("INVALID_INTERVAL", "Elige una frecuencia de 5, 15, 30 o 60 minutos.")
      return
    }
    start(minutes)
  }

  private fun start(minutes: Int?) {
    if (started || finished) return
    started = true
    expectedMinutes = minutes
    setting = minutes != null
    sendCurrent()
  }

  private fun sendCurrent() {
    if (finished) return
    stopTimer()
    writeAcknowledged = false
    pendingResponse = null
    val bytes = try { if (setting) setCommand(currentType, expectedMinutes ?: 0) else readCommand(currentType) } catch (_: Exception) { null }
    if (bytes == null || bytes.size != 16 || (bytes[0].toInt() and 0xff) != (if (setting) 0x2A else 0x2B)) {
      fail("SDK_COMMAND", "El SDK no pudo preparar la configuración del brazalete.")
      return
    }
    if (setting) mayHaveChangedDevice = true
    armTimer(5_000, "SETTINGS_WRITE_TIMEOUT", "El brazalete no confirmó la solicitud de configuración.")
    try { send(bytes.copyOf()) }
    catch (_: Exception) { fail("SETTINGS_WRITE_FAILED", "No se pudo enviar la configuración al brazalete.") }
  }

  fun didWrite(success: Boolean) {
    if (!started || finished || writeAcknowledged) return
    if (!success) {
      fail("SETTINGS_WRITE_FAILED", "El brazalete no recibió la solicitud de configuración.")
      return
    }
    writeAcknowledged = true
    val pending = pendingResponse
    if (pending != null) advance(pending)
    else armTimer(10_000, "SETTINGS_RESPONSE_TIMEOUT", "No se pudo confirmar la configuración del brazalete.")
  }

  fun receive(bytes: ByteArray) {
    if (!started || finished) return
    val decoded = JCVitalRecordingCodec.parse(bytes) ?: return
    if (decoded["operation"] != if (setting) "set" else "get") return
    if (!setting && decoded["dataType"] != currentType) return
    if (!writeAcknowledged) pendingResponse = decoded else advance(decoded)
  }

  private fun advance(response: Map<String, Any>) {
    if (finished) return
    stopTimer()
    pendingResponse = null
    if (setting) { setting = false; sendCurrent(); return }
    val settings = response["settings"] as? Map<*, *> ?: run {
      fail("SETTINGS_RESPONSE_INVALID", "No se pudo interpretar la configuración del brazalete.")
      return
    }
    val minutes = expectedMinutes
    if (minutes != null && (settings["mode"] != 2 || settings["intervalMinutes"] != minutes || settings["startTime"] != "00:00" || settings["endTime"] != "23:59" || settings["weekMask"] != 127)) {
      fail("SETTINGS_NOT_CONFIRMED", "El brazalete no confirmó la frecuencia elegida.")
      return
    }
    values[arrayOf("heartRate", "oxygen", "temperature")[currentType - 1]] = settings
    currentType++
    if (currentType > 3) { finished = true; completion(values.toMap(), null) }
    else { setting = expectedMinutes != null; sendCurrent() }
  }

  fun cancel(code: String, message: String) = fail(code, message)

  private fun stopTimer() {
    timerGeneration++
    cancelTimer?.invoke()
    cancelTimer = null
  }

  private fun armTimer(delay: Long, code: String, message: String) {
    stopTimer()
    val token = timerGeneration
    cancelTimer = schedule(delay) { if (!finished && token == timerGeneration) fail(code, message) }
  }

  private fun fail(code: String, message: String) {
    if (finished) return
    finished = true
    stopTimer()
    pendingResponse = null
    val detail = if (mayHaveChangedDevice) " El equipo podría conservar cambios parciales; vuelve a consultar su configuración." else ""
    completion(null, JCVitalRecordingFailure(code, message + detail))
  }
}
