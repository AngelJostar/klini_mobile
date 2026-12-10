package expo.modules.klinijcvital

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.BluetoothStatusCodes
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.content.pm.PackageManager
import android.location.LocationManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelUuid
import com.jstyle.blesdkv8.Util.BleSDK
import com.jstyle.blesdkv8.callback.DataListener2301
import com.jstyle.blesdkv8.model.AutoMode
import com.jstyle.blesdkv8.model.MyAutomaticHRMonitoring
import expo.modules.interfaces.permissions.PermissionsResponseListener
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

/** BLE link survives UI/background transitions while the Android process lives. */
@SuppressLint("MissingPermission")
class KliniJCVitalModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private var foreground = true
  private var destroyed = false
  private var generation = 0
  private var scanCallback: ScanCallback? = null
  private var scanTimeout: Runnable? = null
  private val discovered = linkedMapOf<String, Discovered>()
  private var gatt: BluetoothGatt? = null
  private var writeCharacteristic: BluetoothGattCharacteristic? = null
  private var ready = false
  private var mtuPending = false
  private var serviceDiscoveryStarted = false
  private var deviceId: String? = null
  private var deviceName: String? = null
  private var connectPromise: Promise? = null
  private var permissionPromise: Promise? = null
  private var connectTimeout: Runnable? = null
  private var writeTimeout: Runnable? = null
  private var readWindowTimeout: Runnable? = null
  private val writes = ArrayDeque<ByteArray>()
  private var writeInFlight = false
  private var readPromise: Promise? = null
  private var packetBudget = 0
  private var recording: JCVitalRecordingTransaction? = null
  private var recordingWriteInFlight = false
  private var recordingWriteTimeout: Runnable? = null
  private var desiredId: String? = null
  private var desiredName: String? = null
  private var retryAllowed = false
  private var retryAttempt = 0
  private var retryTask: Runnable? = null

  private data class Discovered(val device: BluetoothDevice, val name: String)

  override fun definition() = ModuleDefinition {
    Name("KliniJCVital")
    Events("onDevice", "onState", "onPacket")

    AsyncFunction("getAvailability") { promise: Promise -> dispatch(promise) { promise.resolve(availability()) } }
    AsyncFunction("requestPermissions") { promise: Promise -> dispatch(promise) { requestPermissions(promise) } }
    AsyncFunction("startScan") { promise: Promise -> dispatch(promise) { startScan(); promise.resolve() } }
    AsyncFunction("stopScan") { promise: Promise -> dispatch(promise) { stopScanInternal(true); promise.resolve() } }
    AsyncFunction("connect") { id: String, promise: Promise -> dispatch(promise) { connect(id, promise) } }
    AsyncFunction("disconnect") { promise: Promise -> dispatch(promise) { release("disconnected", "user_disconnected", "Brazalete desconectado."); promise.resolve() } }
    AsyncFunction("readLatest") { promise: Promise -> dispatch(promise) { readLatest(promise) } }
    AsyncFunction("getConnectionState") { promise: Promise -> dispatch(promise) { promise.resolve(connectionState()) } }
    AsyncFunction("resumeConnection") { id: String, name: String, promise: Promise -> dispatch(promise) { resumeConnection(id, name); promise.resolve() } }
    AsyncFunction("getRecordingSettings") { promise: Promise -> dispatch(promise) { recordingSettings(null, promise) } }
    AsyncFunction("setRecordingInterval") { minutes: Int, promise: Promise -> dispatch(promise) { recordingSettings(minutes, promise) } }
    AsyncFunction("cancelRecordingSettings") { promise: Promise -> dispatch(promise) {
      // Cancel the logical request only. Its actual GATT write keeps the ACK
      // owner/deadline until transport completion; history and BLE stay intact.
      recording?.cancel("CANCELLED", "La consulta o configuración de frecuencia se canceló.")
      promise.resolve()
    } }

    OnActivityEntersForeground { main.post { if (!destroyed) { foreground = true; if (!ready && gatt == null) scheduleReconnect(immediate = true) } } }
    OnActivityEntersBackground {
      main.post {
        foreground = false
        // Keep the established GATT link. Android may still terminate a process
        // without a foreground service; this is not a process-survival promise.
        stopScanInternal(false)
        cancelRead("background", "La consulta se pausó al salir de Klini.")
        recording?.cancel("BACKGROUND", "La configuración se pausó al salir de Klini.")
      }
    }
    OnDestroy {
      main.post {
        destroyed = true
        foreground = false
        permissionPromise?.reject("module_destroyed", "Se cerró la conexión con el brazalete.", null)
        permissionPromise = null
        release("disconnected", "module_destroyed", "Se cerró la conexión con el brazalete.", emit = false)
      }
    }
  }

  private fun dispatch(promise: Promise, action: () -> Unit) {
    main.post {
      if (destroyed) { promise.reject("module_destroyed", "La conexión ya no está disponible.", null); return@post }
      try { action() }
      catch (_: SecurityException) { rejectDispatch(promise, "permission_denied", "Autoriza Bluetooth para conectar el brazalete.", closeSession = true) }
      catch (error: DeviceException) {
        rejectDispatch(promise, error.code, error.message ?: "No se pudo completar la operación Bluetooth.", closeSession = error.code in setOf("permission_denied", "bluetooth_off"))
      }
      catch (_: Exception) { rejectDispatch(promise, "bluetooth_error", "No se pudo completar la operación Bluetooth.", closeSession = true) }
    }
  }

  private fun rejectDispatch(promise: Promise, code: String, message: String, closeSession: Boolean) {
    val pendingSessionPromise = connectPromise === promise || readPromise === promise
    if (closeSession) release("error", code, message)
    if (!closeSession || !pendingSessionPromise) promise.reject(code, message, null)
  }

  private fun context(): Context = appContext.reactContext ?: throw DeviceException("activity_unavailable", "Abre Klini para conectar el brazalete.")
  private fun adapter(): BluetoothAdapter? = (context().getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter
  private fun requiredPermissions(): Array<String> = if (Build.VERSION.SDK_INT >= 31) {
    arrayOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT)
  } else arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
  private fun granted(): Boolean = requiredPermissions().all { context().checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }

  private fun availability(): Map<String, Any> {
    if (!context().packageManager.hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE) || adapter() == null) {
      return mapOf("supported" to false, "bluetoothState" to "unavailable", "reason" to "Bluetooth LE no está disponible en este dispositivo.")
    }
    if (!granted()) return mapOf("supported" to true, "bluetoothState" to "unauthorized", "reason" to "Autoriza el acceso a Bluetooth al buscar el brazalete.")
    return if (adapter()?.isEnabled == true) mapOf("supported" to true, "bluetoothState" to "on")
    else mapOf("supported" to true, "bluetoothState" to "off", "reason" to "Activa Bluetooth en tu teléfono.")
  }

  private fun requestPermissions(promise: Promise) {
    if (!foreground || appContext.currentActivity == null) throw DeviceException("activity_unavailable", "Abre Klini para autorizar Bluetooth.")
    if (granted()) { promise.resolve(mapOf("granted" to true)); return }
    if (permissionPromise != null) throw DeviceException("busy", "Ya hay una solicitud de permiso abierta.")
    val permissions = appContext.permissions ?: throw DeviceException("permissions_unavailable", "No se pudo solicitar el permiso de Bluetooth.")
    permissionPromise = promise
    try {
      permissions.askForPermissions(PermissionsResponseListener {
        main.post {
          if (permissionPromise !== promise) return@post
          permissionPromise = null
          if (destroyed) promise.reject("module_destroyed", "Se cerró la solicitud de Bluetooth.", null)
          else promise.resolve(mapOf("granted" to granted()))
        }
      }, *requiredPermissions())
    } catch (error: Exception) { permissionPromise = null; throw error }
  }

  private fun requireBluetooth() {
    if (!foreground) throw DeviceException("background", "Mantén Klini abierta para usar el brazalete.")
    if (!granted()) throw DeviceException("permission_denied", "Autoriza Bluetooth antes de buscar el brazalete.")
    if (adapter()?.isEnabled != true) throw DeviceException("bluetooth_off", "Activa Bluetooth en tu teléfono.")
  }

  private fun connectionState(): Map<String, Any> {
    val status = if (ready && gatt != null) "connected" else if (gatt != null || connectPromise != null) "connecting" else if (scanCallback != null) "scanning" else if (desiredId != null) "disconnected" else "idle"
    val state = mutableMapOf<String, Any>("status" to status,
      "reconnecting" to (!ready && retryAllowed && desiredId != null),
      "busy" to (readPromise != null || recording != null || recordingWriteInFlight || writeInFlight || writes.isNotEmpty() || gatt != null && !ready))
    (deviceId ?: desiredId)?.let { state["deviceId"] = it }
    (deviceName ?: desiredName)?.let { state["deviceName"] = it }
    return state
  }

  /** Reconnection is limited to a previously approved, exact MAC from Klini. */
  private fun resumeConnection(id: String, name: String) {
    val address = id.uppercase(Locale.US)
    if (!BluetoothAdapter.checkBluetoothAddress(address)) throw DeviceException("invalid_device", "El identificador del brazalete no es válido.")
    if (gatt != null && deviceId != address) throw DeviceException("busy", "Desconecta el otro brazalete antes de cambiar de equipo.")
    desiredId = address
    desiredName = name.replace(Regex("[\\p{Cc}\\p{Cf}]"), "").trim().take(80).ifBlank { "JC Vital V8" }
    retryAllowed = true
    if (ready || gatt != null) { emitState(if (ready) "connected" else "connecting"); return }
    scheduleReconnect(immediate = true)
  }

  private fun cancelReconnect(forget: Boolean) {
    retryTask?.let(main::removeCallbacks)
    retryTask = null
    if (forget) { desiredId = null; desiredName = null; retryAllowed = false; retryAttempt = 0 }
  }

  private fun scheduleReconnect(immediate: Boolean = false) {
    if (destroyed || !retryAllowed || desiredId == null || ready || gatt != null || retryTask != null) return
    val address = desiredId ?: return
    val delay = if (immediate) 0L else longArrayOf(2_000, 5_000, 10_000, 30_000)[retryAttempt.coerceAtMost(3)]
    retryAttempt++
    emitState("disconnected", "reconnecting", "Reconectando con tu brazalete.")
    retryTask = Runnable {
      retryTask = null
      if (destroyed || !retryAllowed || desiredId != address || ready || gatt != null) return@Runnable
      try {
        if (!granted() || adapter()?.isEnabled != true) { scheduleReconnect(); return@Runnable }
        val remote = adapter()?.getRemoteDevice(address) ?: run { scheduleReconnect(); return@Runnable }
        openGatt(remote, desiredName ?: "JC Vital V8", null)
      } catch (_: Exception) { scheduleReconnect() }
    }.also { main.postDelayed(it, delay) }
  }

  private fun startScan() {
    requireBluetooth()
    if (gatt != null || connectPromise != null) throw DeviceException("busy", "Desconecta el brazalete antes de iniciar otra búsqueda.")
    cancelReconnect(forget = true)
    if (Build.VERSION.SDK_INT <= 30) {
      val location = context().getSystemService(Context.LOCATION_SERVICE) as? LocationManager
      val enabled = if (Build.VERSION.SDK_INT >= 28) location?.isLocationEnabled == true else {
        location?.isProviderEnabled(LocationManager.GPS_PROVIDER) == true || location?.isProviderEnabled(LocationManager.NETWORK_PROVIDER) == true
      }
      if (!enabled) throw DeviceException("location_disabled", "Este Android requiere la ubicación activada para buscar dispositivos Bluetooth.")
    }
    stopScanInternal(false)
    discovered.clear()
    val scanner = adapter()?.bluetoothLeScanner ?: throw DeviceException("scanner_unavailable", "La búsqueda Bluetooth no está disponible.")
    val token = ++generation
    val callback = object : ScanCallback() {
      override fun onScanResult(callbackType: Int, result: ScanResult) { main.post { found(this, token, result) } }
      override fun onBatchScanResults(results: MutableList<ScanResult>) { main.post { results.take(25).forEach { found(this, token, it) } } }
      override fun onScanFailed(errorCode: Int) {
        main.post {
          if (scanCallback !== this || token != generation) return@post
          stopScanInternal(false)
          emitState("error", "scan_failed", "No se pudo buscar el brazalete. Intenta de nuevo.")
        }
      }
    }
    scanCallback = callback
    try {
      scanner.startScan(listOf(ScanFilter.Builder().setServiceUuid(ParcelUuid(SERVICE)).build()), ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(), callback)
    } catch (error: Exception) { scanCallback = null; throw error }
    emitState("scanning")
    scanTimeout = Runnable { if (scanCallback === callback && token == generation) stopScanInternal(true) }.also { main.postDelayed(it, 10_000) }
  }

  private fun found(callback: ScanCallback, token: Int, result: ScanResult) {
    if (destroyed || !foreground || scanCallback !== callback || token != generation) return
    try {
      if (result.scanRecord?.serviceUuids?.contains(ParcelUuid(SERVICE)) != true) return
      val id = result.device.address.uppercase(Locale.US)
      if (!BluetoothAdapter.checkBluetoothAddress(id) || (!discovered.containsKey(id) && discovered.size >= 25)) return
      val name = (result.scanRecord?.deviceName ?: result.device.name ?: "Dispositivo Bluetooth").replace(Regex("[\\p{Cc}\\p{Cf}]"), "").take(96).ifBlank { "Dispositivo Bluetooth" }
      discovered[id] = Discovered(result.device, name)
      emit("onDevice", mapOf("id" to id, "name" to name, "rssi" to result.rssi))
    } catch (_: SecurityException) {
      stopScanInternal(false)
      emitState("error", "permission_denied", "Se retiró el permiso de Bluetooth.")
    }
  }

  private fun stopScanInternal(emit: Boolean) {
    val callback = scanCallback
    scanCallback = null
    scanTimeout?.let(main::removeCallbacks)
    scanTimeout = null
    if (callback != null) {
      try { adapter()?.bluetoothLeScanner?.stopScan(callback) } catch (_: Exception) { /* Permission revocation must not prevent cleanup. */ }
      if (emit) emitState("idle")
    }
  }

  private fun connect(id: String, promise: Promise) {
    requireBluetooth()
    if (gatt != null || connectPromise != null) throw DeviceException("busy", "Ya hay una conexión Bluetooth en curso.")
    val selected = discovered[id.uppercase(Locale.US)] ?: throw DeviceException("device_not_scanned", "Busca y selecciona de nuevo el brazalete.")
    cancelReconnect(forget = true)
    desiredId = selected.device.address.uppercase(Locale.US)
    desiredName = selected.name
    openGatt(selected.device, selected.name, promise)
  }

  private fun openGatt(selected: BluetoothDevice, name: String, promise: Promise?) {
    stopScanInternal(false)
    val token = ++generation
    deviceId = selected.address.uppercase(Locale.US)
    deviceName = name
    ready = false
    connectPromise = promise
    emitState("connecting")
    val callback = callback(token)
    try {
      gatt = selected.connectGatt(context(), false, callback, BluetoothDevice.TRANSPORT_LE)
      if (gatt == null) { fail("connect_failed", "No se pudo iniciar la conexión con el brazalete."); return }
    } catch (_: Exception) { fail("connect_failed", "No se pudo iniciar la conexión con el brazalete."); return }
    connectTimeout = Runnable { if (token == generation && !ready) fail("connect_timeout", "El brazalete no completó la conexión. Acércalo e intenta de nuevo.") }.also { main.postDelayed(it, 15_000) }
  }

  private fun callback(token: Int) = object : BluetoothGattCallback() {
    override fun onConnectionStateChange(active: BluetoothGatt, status: Int, newState: Int) {
      main.post {
        if (!current(active, token)) return@post
        if (status != BluetoothGatt.GATT_SUCCESS || newState == BluetoothProfile.STATE_DISCONNECTED) {
          fail("disconnected", "Se perdió la conexión con el brazalete."); return@post
        }
        if (newState == BluetoothProfile.STATE_CONNECTED && !mtuPending && !serviceDiscoveryStarted) {
          try {
            // Vendor historical/sleep packets can exceed the initial 20-byte ATT payload.
            // Android 14+ may negotiate 517 regardless of this requested transport size.
            mtuPending = true
            if (!active.requestMtu(153)) { mtuPending = false; discoverServices(active, token) }
          } catch (_: SecurityException) { fail("permission_denied", "Se retiró el permiso de Bluetooth.") }
          catch (_: Exception) { fail("discovery_failed", "No se pudo preparar la conexión con el brazalete.") }
        }
      }
    }

    override fun onMtuChanged(active: BluetoothGatt, mtu: Int, status: Int) {
      main.post {
        if (!current(active, token) || !mtuPending) return@post
        mtuPending = false
        // A rejected MTU change can still support the smaller historical packets.
        discoverServices(active, token)
      }
    }

    override fun onServicesDiscovered(active: BluetoothGatt, status: Int) {
      main.post {
        if (!current(active, token) || ready) return@post
        try {
          if (status != BluetoothGatt.GATT_SUCCESS) { fail("discovery_failed", "No se pudieron consultar los servicios del brazalete."); return@post }
          val service = active.getService(SERVICE)
          val write = service?.getCharacteristic(WRITE)
          val notify = service?.getCharacteristic(NOTIFY)
          val descriptor = notify?.getDescriptor(CCCD)
          if (write == null || notify == null || descriptor == null || write.properties and BluetoothGattCharacteristic.PROPERTY_WRITE == 0) {
            fail("unsupported_device", "Este dispositivo no expone el protocolo esperado del JC Vital V8."); return@post
          }
          val cccd = when {
            notify.properties and BluetoothGattCharacteristic.PROPERTY_NOTIFY != 0 -> BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
            notify.properties and BluetoothGattCharacteristic.PROPERTY_INDICATE != 0 -> BluetoothGattDescriptor.ENABLE_INDICATION_VALUE
            else -> { fail("unsupported_device", "El dispositivo no permite recibir los datos del brazalete."); return@post }
          }
          writeCharacteristic = write
          if (!active.setCharacteristicNotification(notify, true)) { fail("notify_failed", "No se pudieron habilitar las lecturas del brazalete."); return@post }
          val started = if (Build.VERSION.SDK_INT >= 33) active.writeDescriptor(descriptor, cccd) == BluetoothStatusCodes.SUCCESS else {
            @Suppress("DEPRECATION")
            descriptor.value = cccd
            @Suppress("DEPRECATION")
            active.writeDescriptor(descriptor)
          }
          if (!started) fail("notify_failed", "No se pudieron habilitar las lecturas del brazalete.")
        } catch (_: Exception) { fail("notify_failed", "No se pudieron habilitar las lecturas del brazalete.") }
      }
    }

    override fun onDescriptorWrite(active: BluetoothGatt, descriptor: BluetoothGattDescriptor, status: Int) {
      main.post {
        if (!current(active, token) || ready || descriptor.uuid != CCCD || descriptor.characteristic.uuid != NOTIFY) return@post
        if (status != BluetoothGatt.GATT_SUCCESS) { fail("notify_failed", "El brazalete no confirmó la recepción de datos."); return@post }
        ready = true
        desiredId = deviceId
        desiredName = deviceName
        retryAllowed = true
        retryAttempt = 0
        cancelReconnect(forget = false)
        connectTimeout?.let(main::removeCallbacks)
        connectTimeout = null
        val promise = connectPromise
        connectPromise = null
        emitState("connected")
        promise?.resolve()
      }
    }

    @Deprecated("Used on Android before API 33")
    override fun onCharacteristicChanged(active: BluetoothGatt, characteristic: BluetoothGattCharacteristic) {
      @Suppress("DEPRECATION")
      val bytes = characteristic.value?.copyOf() ?: return
      main.post { if (current(active, token) && characteristic.uuid == NOTIFY) receive(bytes) }
    }

    override fun onCharacteristicChanged(active: BluetoothGatt, characteristic: BluetoothGattCharacteristic, value: ByteArray) {
      val bytes = value.copyOf()
      main.post { if (current(active, token) && characteristic.uuid == NOTIFY) receive(bytes) }
    }

    override fun onCharacteristicWrite(active: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) {
      main.post {
        if (!current(active, token) || characteristic.uuid != WRITE) return@post
        if (recordingWriteInFlight) {
          recordingWriteInFlight = false
          recordingWriteTimeout?.let(main::removeCallbacks)
          recordingWriteTimeout = null
          recording?.didWrite(status == BluetoothGatt.GATT_SUCCESS)
          return@post
        }
        if (!writeInFlight) return@post
        writeTimeout?.let(main::removeCallbacks)
        writeTimeout = null
        writeInFlight = false
        if (status != BluetoothGatt.GATT_SUCCESS) { fail("write_failed", "El brazalete no recibió la consulta."); return@post }
        sendNext()
      }
    }
  }

  private fun current(active: BluetoothGatt, token: Int) = !destroyed && gatt === active && token == generation

  private fun discoverServices(active: BluetoothGatt, token: Int) {
    if (!current(active, token) || serviceDiscoveryStarted) return
    serviceDiscoveryStarted = true
    try { if (!active.discoverServices()) fail("discovery_failed", "No se pudieron consultar los servicios del brazalete.") }
    catch (_: SecurityException) { fail("permission_denied", "Se retiró el permiso de Bluetooth.") }
    catch (_: Exception) { fail("discovery_failed", "No se pudieron consultar los servicios del brazalete.") }
  }

  private fun readLatest(promise: Promise) {
    requireBluetooth()
    if (!ready || gatt == null) throw DeviceException("not_connected", "Conecta el brazalete antes de consultar sus datos.")
    if (recording != null || recordingWriteInFlight || readPromise != null || writeInFlight || writes.isNotEmpty()) throw DeviceException("busy", "Espera a que termine la consulta actual.")
    // Only SDK read commands. No measurement starts, clock changes, streaming,
    // calibration, deleting records, pairing changes, OTA or firmware writes.
    val start: Byte = 0
    val commands = listOf(
      BleSDK.GetDeviceBatteryLevel(),
      BleSDK.GetStaticHRWithMode(start, ""),
      BleSDK.GetTotalActivityDataWithMode(start, ""),
      BleSDK.GetDetailSleepDataWithMode(start, ""),
      BleSDK.Oxygen_data(start, ""),
      BleSDK.GetTemperature_historyData(start, "")
    )
    if (commands.any { it.size != 16 || (it[0].toInt() and 0xff) !in READ_COMMANDS || it[1].toInt() != 0 }) {
      throw DeviceException("invalid_sdk_command", "El SDK produjo una consulta no permitida.")
    }
    readPromise = promise
    packetBudget = 512
    readWindowTimeout?.let(main::removeCallbacks)
    readWindowTimeout = Runnable { packetBudget = 0 }.also { main.postDelayed(it, 30_000) }
    commands.forEach { writes.addLast(it.copyOf()) }
    sendNext()
  }

  private fun sendNext() {
    if (!ready || writeInFlight) return
    val active = gatt ?: return
    val characteristic = writeCharacteristic ?: return
    val bytes = writes.removeFirstOrNull()
    if (bytes == null) { val promise = readPromise; readPromise = null; promise?.resolve(); return }
    val token = generation
    try {
      characteristic.writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
      writeInFlight = true
      val started = if (Build.VERSION.SDK_INT >= 33) {
        active.writeCharacteristic(characteristic, bytes, BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT) == BluetoothStatusCodes.SUCCESS
      } else {
        @Suppress("DEPRECATION")
        characteristic.value = bytes
        @Suppress("DEPRECATION")
        active.writeCharacteristic(characteristic)
      }
      if (!started) { fail("write_failed", "No se pudo enviar la consulta al brazalete."); return }
      writeTimeout = Runnable { if (current(active, token) && writeInFlight) fail("write_timeout", "El brazalete no confirmó la consulta. Intenta conectarlo de nuevo.") }.also { main.postDelayed(it, 5_000) }
    } catch (_: Exception) { fail("write_failed", "No se pudo enviar la consulta al brazalete.") }
  }

  private fun cancelRead(code: String, message: String) {
    writes.clear()
    readWindowTimeout?.let(main::removeCallbacks)
    readWindowTimeout = null
    packetBudget = 0
    val promise = readPromise
    readPromise = null
    promise?.reject(code, message, null)
    // An in-flight GATT response-write retains its transport deadline/ACK.
    // Do not let a late ACK get mistaken for a later settings operation.
  }

  private fun recordingSettings(minutes: Int?, promise: Promise) {
    requireBluetooth()
    if (!ready || gatt == null) throw DeviceException("not_connected", "Conecta el brazalete para consultar su frecuencia de registros.")
    if (recording != null || recordingWriteInFlight || readPromise != null || writeInFlight || writes.isNotEmpty()) throw DeviceException("busy", "Espera a que termine la operación actual del brazalete.")
    if (minutes != null && minutes !in setOf(5, 15, 30, 60)) throw DeviceException("invalid_interval", "Elige una frecuencia de 5, 15, 30 o 60 minutos.")
    fun autoMode(type: Int): AutoMode? = when (type) { 1 -> AutoMode.AutoHeartRate; 2 -> AutoMode.AutoSpo2; 3 -> AutoMode.AutoTemp; else -> null }
    recording = JCVitalRecordingTransaction(
      send = { bytes -> writeRecording(bytes) },
      readCommand = { type -> autoMode(type)?.let { BleSDK.GetAutomatic(it) } },
      setCommand = { type, interval ->
        autoMode(type)?.let { mode ->
          val settings = MyAutomaticHRMonitoring()
          settings.setOpen(2)
          settings.setStartHour(0)
          settings.setStartMinute(0)
          settings.setEndHour(23)
          settings.setEndMinute(59)
          settings.setWeek(127)
          settings.setTime(interval)
          BleSDK.SetAutomaticHRMonitoring(settings, mode)
        }
      },
      schedule = { delay, task ->
        val callback = Runnable { task() }
        main.postDelayed(callback, delay)
        val cancel: () -> Unit = { main.removeCallbacks(callback) }
        cancel
      },
      completion = { settings, failure ->
        recording = null
        if (failure == null && settings != null) promise.resolve(settings)
        else promise.reject(failure?.code ?: "SETTINGS_RESPONSE_INVALID", failure?.message ?: "No se pudo confirmar la configuración del brazalete.", null)
      }
    )
    if (minutes == null) recording?.startRead() else recording?.startSet(minutes)
  }

  private fun writeRecording(bytes: ByteArray) {
    val active = gatt ?: throw IllegalStateException()
    val characteristic = writeCharacteristic ?: throw IllegalStateException()
    if (!ready || recordingWriteInFlight || writeInFlight || bytes.size != 16 || (bytes[0].toInt() and 0xff) !in setOf(0x2A, 0x2B)) throw IllegalStateException()
    characteristic.writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
    recordingWriteInFlight = true
    val started = try {
      if (Build.VERSION.SDK_INT >= 33) active.writeCharacteristic(characteristic, bytes, BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT) == BluetoothStatusCodes.SUCCESS
      else {
        @Suppress("DEPRECATION")
        characteristic.value = bytes.copyOf()
        @Suppress("DEPRECATION")
        active.writeCharacteristic(characteristic)
      }
    } catch (_: Exception) { false }
    if (!started) { recordingWriteInFlight = false; throw IllegalStateException() }
    val token = generation
    recordingWriteTimeout = Runnable {
      if (current(active, token) && recordingWriteInFlight) {
        recording?.cancel("SETTINGS_WRITE_TIMEOUT", "El brazalete no confirmó la configuración.")
        // This is a stalled GATT write, not a missing record/settings response.
        fail("write_timeout", "Se está recuperando la comunicación con el brazalete.")
      }
    }.also { main.postDelayed(it, 6_000) }
  }

  private fun receive(bytes: ByteArray) {
    if (bytes.isNotEmpty() && (bytes[0].toInt() and 0xff) in setOf(0x2A, 0x2B)) {
      recording?.receive(bytes)
      return
    }
    if (!foreground) return
    if (!ready || packetBudget <= 0 || bytes.isEmpty() || bytes.size > 512) return
    // Do not pass unrelated SDK protocols (including ECG streams) to the vendor parser.
    if ((bytes[0].toInt() and 0xff) !in READ_RESPONSES) return
    packetBudget--
    try {
      BleSDK.DataParsingWithData(bytes, object : DataListener2301 {
        override fun dataCallback(data: MutableMap<String, Any>?) {
          val kind = PACKET_TYPES[data?.get("dataType")?.toString()] ?: return
          val value = data?.get("dicData") ?: return
          val payload = safePayload(value) ?: return
          val id = deviceId ?: return
          val name = deviceName ?: return
          emit("onPacket", mapOf("kind" to kind, "payload" to payload, "deviceId" to id, "deviceName" to name, "receivedAt" to timestamp()))
        }
        override fun dataCallback(data: ByteArray?) { /* Raw SDK/ECG frames are not exposed. */ }
      })
    } catch (_: Exception) { /* A truncated or unknown notification is not a reading. */ }
  }

  private fun safePayload(value: Any?): Any? {
    var budget = 32_768
    fun copy(item: Any?, depth: Int): Any? {
      if (depth > 4) throw IllegalArgumentException()
      return when (item) {
        null -> null
        is String -> { budget -= item.length; if (item.length > 8192 || budget < 0) throw IllegalArgumentException(); item }
        is Boolean -> item
        is Number -> { if (!item.toDouble().isFinite()) throw IllegalArgumentException(); item }
        is Map<*, *> -> { if (item.size > 32) throw IllegalArgumentException(); item.entries.associate { entry -> val key = entry.key as? String ?: throw IllegalArgumentException(); if (key.length > 128) throw IllegalArgumentException(); key to copy(entry.value, depth + 1) } }
        is Collection<*> -> { if (item.size > 256) throw IllegalArgumentException(); item.map { copy(it, depth + 1) } }
        else -> throw IllegalArgumentException()
      }
    }
    return try { if (value !is Map<*, *> && value !is Collection<*>) null else copy(value, 0) } catch (_: IllegalArgumentException) { null }
  }

  private fun fail(code: String, message: String) {
    val shouldRetry = retryAllowed && desiredId != null && code != "unsupported_device"
    release("error", code, message, forgetDesired = !shouldRetry)
    if (shouldRetry) scheduleReconnect()
  }

  private fun release(status: String, code: String, message: String, emit: Boolean = true, forgetDesired: Boolean = true) {
    val hadSession = scanCallback != null || gatt != null || connectPromise != null || ready
    cancelReconnect(forgetDesired)
    recording?.cancel("DISCONNECTED", "La configuración se interrumpió al desconectarse el brazalete.")
    generation++
    stopScanInternal(false)
    listOf(connectTimeout, writeTimeout, readWindowTimeout, recordingWriteTimeout).forEach { it?.let(main::removeCallbacks) }
    connectTimeout = null
    writeTimeout = null
    readWindowTimeout = null
    recordingWriteTimeout = null
    recordingWriteInFlight = false
    packetBudget = 0
    ready = false
    mtuPending = false
    serviceDiscoveryStarted = false
    writes.clear()
    writeInFlight = false
    writeCharacteristic = null
    val active = gatt
    gatt = null
    try { active?.disconnect() } catch (_: Exception) { /* Always close the old handle. */ }
    try { active?.close() } catch (_: Exception) { /* A revoked permission must not retain session data. */ }
    connectPromise?.reject(code, message, null)
    connectPromise = null
    readPromise?.reject(code, message, null)
    readPromise = null
    discovered.clear()
    if (emit && (hadSession || status == "error")) emitState(status, code, message)
    deviceId = null
    deviceName = null
  }

  private fun emitState(status: String, code: String? = null, message: String? = null) {
    val data = mutableMapOf<String, Any>("status" to status)
    (deviceId ?: desiredId)?.let { data["deviceId"] = it }
    (deviceName ?: desiredName)?.let { data["deviceName"] = it }
    data["reconnecting"] = !ready && retryAllowed && desiredId != null
    data["busy"] = readPromise != null || recording != null || recordingWriteInFlight || writeInFlight || writes.isNotEmpty() || gatt != null && !ready
    code?.let { data["code"] = it }
    message?.let { data["message"] = it }
    emit("onState", data)
  }

  private fun emit(event: String, data: Map<String, Any>) { if (!destroyed) sendEvent(event, data) }
  private fun timestamp(): String = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.format(Date())
  private class DeviceException(val code: String, message: String) : Exception(message)

  companion object {
    private val SERVICE = UUID.fromString("0000fff0-0000-1000-8000-00805f9b34fb")
    private val WRITE = UUID.fromString("0000fff6-0000-1000-8000-00805f9b34fb")
    private val NOTIFY = UUID.fromString("0000fff7-0000-1000-8000-00805f9b34fb")
    private val CCCD = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
    private val READ_COMMANDS = setOf(0x13, 0x55, 0x51, 0x53, 0x66, 0x62)
    private val READ_RESPONSES = READ_COMMANDS + 0x54
    private val PACKET_TYPES = mapOf("9" to "battery", "28" to "heart-rate", "27" to "heart-rate", "24" to "steps", "26" to "sleep", "68" to "oxygen", "59" to "temperature")
  }
}
