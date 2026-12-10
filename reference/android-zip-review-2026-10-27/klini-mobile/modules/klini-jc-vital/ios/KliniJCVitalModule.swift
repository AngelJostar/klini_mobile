import CoreBluetooth
import ExpoModulesCore
import Foundation
import UIKit

public final class KliniJCVitalModule: Module {
  private lazy var transport = JCVitalCentral { [weak self] name, body in self?.sendEvent(name, body) }

  public func definition() -> ModuleDefinition {
    Name("KliniJCVital")
    Events("onDevice", "onState", "onPacket")
    OnCreate { DispatchQueue.main.async { self.transport.prepareRestoration() } }
    AsyncFunction("getAvailability") { () -> [String: Any] in self.transport.availability() }.runOnQueue(.main)
    AsyncFunction("getConnectionState") { () -> [String: Any] in self.transport.connectionState() }.runOnQueue(.main)
    AsyncFunction("requestPermissions") { () -> [String: Bool] in
      // iOS can only prompt when creating a central. Not-determined permits
      // proceeding to the explicit startScan action; it is not an authorization claim.
      return ["granted": KJVCodec.isAvailable() && CBManager.authorization != .denied && CBManager.authorization != .restricted]
    }.runOnQueue(.main)
    AsyncFunction("startScan") { (promise: Promise) in self.transport.startScan(promise) }.runOnQueue(.main)
    AsyncFunction("stopScan") { self.transport.stopScan() }.runOnQueue(.main)
    AsyncFunction("connect") { (id: String, promise: Promise) in self.transport.connect(id, promise) }.runOnQueue(.main)
    AsyncFunction("resumeConnection") { (id: String, name: String, promise: Promise) in self.transport.resumeConnection(id, name: name, promise) }.runOnQueue(.main)
    AsyncFunction("disconnect") { self.transport.disconnect() }.runOnQueue(.main)
    AsyncFunction("readLatest") { (promise: Promise) in self.transport.readLatest(promise) }.runOnQueue(.main)
    AsyncFunction("getRecordingSettings") { (promise: Promise) in self.transport.getRecordingSettings(promise) }.runOnQueue(.main)
    AsyncFunction("setRecordingInterval") { (minutes: Int, promise: Promise) in self.transport.setRecordingInterval(minutes, promise) }.runOnQueue(.main)
    AsyncFunction("cancelRecordingSettings") { self.transport.cancelRecordingSettings() }.runOnQueue(.main)
    OnAppEntersBackground { DispatchQueue.main.async { self.transport.enterBackground() } }
    OnAppEntersForeground { DispatchQueue.main.async { self.transport.enterForeground() } }
    OnDestroy {
      let connection = self.transport
      DispatchQueue.main.async { connection.dispose() }
    }
  }
}

/** Every operation and CoreBluetooth callback is serialized on the main queue. */
private final class JCVitalCentral: NSObject, CBCentralManagerDelegate, CBPeripheralDelegate {
  private let serviceID = CBUUID(string: "FFF0")
  private let writeID = CBUUID(string: "FFF6")
  private let notifyID = CBUUID(string: "FFF7")
  private let emit: (String, [String: Any]) -> Void
  private var central: CBCentralManager?
  // Restoration is staged only. JS must validate the hydrated owner/link before
  // resumeConnection adopts a peripheral or any records can be requested.
  private var restored: [String: CBPeripheral] = [:]
  private var discovered: [String: CBPeripheral] = [:]
  private var discoveredNames: [String: String] = [:]
  private var selected: CBPeripheral?
  private var desiredID: UUID?
  private var selectedName: String?
  private var writeCharacteristic: CBCharacteristic?
  private var notifyCharacteristic: CBCharacteristic?
  private var scanning = false
  private var scanWanted = false
  private var ready = false
  private var discovering = false
  private var reconnectApproved = false
  private var reconnectAttempt = 0
  private var reconnectDeadline: DispatchWorkItem?
  private var currentStatus = "idle"
  private var lastCode: String?
  private var recordingTransaction: JCVitalRecordingTransaction?
  // CoreBluetooth write acknowledgements do not carry an application request ID.
  // Keep their ownership beyond a cancelled/timed-out logical transaction.
  private var inFlightWrite: ((Error?) -> Void)?
  private var gattWriteDeadline: DispatchWorkItem?
  private var gattWriteGeneration = 0
  private var disposed = false
  private var generation = 0
  private var scanStart: Promise?
  private var connectPromise: Promise?
  private var readPromise: Promise?
  private var scanDeadline: DispatchWorkItem?
  private var connectionDeadline: DispatchWorkItem?
  private var writeDeadline: DispatchWorkItem?
  private var readDeadline: DispatchWorkItem?
  private var commands: [(kind: String, type: Int)] = []
  private var currentRead: (kind: String, type: Int)?
  private var waitingWrite = false
  private var responseEnded = false
  private var responseCount = 0
  private var readWarning: (code: String, message: String)?
  private let timestamp: ISO8601DateFormatter = {
    let formatter = ISO8601DateFormatter()
    formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return formatter
  }()

  init(emit: @escaping (String, [String: Any]) -> Void) { self.emit = emit; super.init() }

  func prepareRestoration() {
    // Avoid creating a Bluetooth permission prompt before an explicit action.
    guard !disposed, KJVCodec.isAvailable(), CBManager.authorization == .allowedAlways else { return }
    ensureCentral()
  }

  private func ensureCentral() {
    guard central == nil else { return }
    central = CBCentralManager(delegate: self, queue: .main, options: [
      CBCentralManagerOptionRestoreIdentifierKey: "mx.klini.jc-vital.central.v1"
    ])
  }

  func connectionState() -> [String: Any] {
    var body: [String: Any] = ["status": ready ? "connected" : currentStatus,
      "reconnecting": reconnectApproved && !ready,
      "busy": readPromise != nil || recordingTransaction != nil || inFlightWrite != nil || connectPromise != nil || scanStart != nil]
    if let id = selected?.identifier ?? desiredID { body["deviceId"] = id.uuidString }
    if let selectedName { body["deviceName"] = selectedName }
    if let lastCode { body["code"] = lastCode }
    return body
  }

  func enterBackground() {
    // Background mode preserves the physical link; long history transactions
    // are foreground work and are cancelled without disconnecting the device.
    stopScan()
    abortRead("BACKGROUND", "La consulta se actualizará al volver a Klini.")
    recordingTransaction?.cancel(code: "BACKGROUND", message: "Vuelve a Klini para confirmar la configuración del brazalete.")
  }

  func enterForeground() {
    guard !disposed else { return }
    if reconnectApproved && !ready { requestReconnect() }
    state(ready ? "connected" : currentStatus)
  }

  func availability() -> [String: Any] {
    guard KJVCodec.isAvailable() else {
      return ["supported": false, "bluetoothState": "unavailable", "reason": "El SDK JC Vital V8 requiere una compilación de Klini para un iPhone físico."]
    }
    if CBManager.authorization == .denied || CBManager.authorization == .restricted {
      return ["supported": true, "bluetoothState": "unauthorized", "reason": "Permite Bluetooth para Klini en Ajustes del iPhone."]
    }
    guard let central else { return ["supported": true, "bluetoothState": "unknown"] }
    let status: String
    switch central.state {
    case .poweredOn: status = "on"
    case .poweredOff: status = "off"
    case .unauthorized: status = "unauthorized"
    case .unsupported: status = "unavailable"
    default: status = "unknown"
    }
    return ["supported": true, "bluetoothState": status]
  }

  func startScan(_ promise: Promise) {
    guard !disposed, KJVCodec.isAvailable() else { promise.reject("UNSUPPORTED", "Usa Klini en un iPhone físico con el SDK JC Vital."); return }
    guard UIApplication.shared.applicationState != .background else { promise.reject("BACKGROUND", "Abre Klini para buscar el brazalete."); return }
    guard selected == nil, desiredID == nil, scanStart == nil, !scanning else { promise.reject("BUSY", "Finaliza la operación actual del brazalete."); return }
    guard CBManager.authorization != .denied, CBManager.authorization != .restricted else { promise.reject("PERMISSION_DENIED", "Permite Bluetooth para Klini en Ajustes."); return }
    generation += 1
    let token = generation
    discovered.removeAll(); discoveredNames.removeAll()
    scanWanted = true; scanStart = promise
    scanDeadline?.cancel()
    let deadline = DispatchWorkItem { [weak self] in
      guard let self, self.generation == token, self.scanWanted else { return }
      let waiting = self.scanStart
      self.scanStart = nil
      self.stopScan()
      waiting?.reject("SCAN_TIMEOUT", "No se pudo iniciar Bluetooth. Revisa el permiso y vuelve a buscar.")
    }
    scanDeadline = deadline
    DispatchQueue.main.asyncAfter(deadline: .now() + 30, execute: deadline)
    if central == nil {
      ensureCentral()
    } else if central?.state == .poweredOn { beginScan() }
    else if central?.state == .poweredOff { fail("BLUETOOTH_OFF", "Enciende Bluetooth en el iPhone.") }
  }

  private func beginScan() {
    guard scanWanted, !scanning, central?.state == .poweredOn, UIApplication.shared.applicationState != .background else { return }
    scanning = true
    scanDeadline?.cancel()
    state("scanning")
    // Match the supplied demo: another iOS app may already hold the physical
    // connection, so that peripheral need not advertise during this search.
    for peripheral in central?.retrieveConnectedPeripherals(withServices: [serviceID]) ?? [] {
      publishCandidate(peripheral, advertisedName: nil, rssi: nil)
    }
    // Advertising FFF0 is not required for a device to expose it after connect.
    // Discover in the foreground, filter candidates below, then verify GATT
    // before notifications/any SDK command. Never connect automatically.
    central?.scanForPeripherals(withServices: nil, options: [CBCentralManagerScanOptionAllowDuplicatesKey: true])
    let token = generation
    let deadline = DispatchWorkItem { [weak self] in
      guard let self, self.generation == token, self.scanning, self.scanWanted else { return }
      self.stopScan()
    }
    scanDeadline = deadline
    DispatchQueue.main.asyncAfter(deadline: .now() + 15, execute: deadline)
    scanStart?.resolve(); scanStart = nil
  }

  private func publishCandidate(_ peripheral: CBPeripheral, advertisedName: String?, rssi: NSNumber?) {
    let id = peripheral.identifier.uuidString
    guard discovered[id] != nil || discovered.count < 25 else { return }
    let name = [advertisedName, peripheral.name].compactMap { $0?.trimmingCharacters(in: .whitespacesAndNewlines) }.first(where: { !$0.isEmpty }) ?? "Brazalete compatible"
    discovered[id] = peripheral; discoveredNames[id] = String(name.prefix(120))
    var body: [String: Any] = ["id": id, "name": discoveredNames[id]!, "rssi": NSNull()]
    if let rssi, rssi.intValue != 127 { body["rssi"] = rssi.intValue }
    emit("onDevice", body)
  }

  func stopScan() {
    scanDeadline?.cancel(); scanDeadline = nil
    if scanning { central?.stopScan() }
    scanning = false; scanWanted = false
    scanStart?.reject("CANCELLED", "Búsqueda cancelada."); scanStart = nil
    if selected == nil && desiredID == nil { state("idle") }
  }

  func connect(_ id: String, _ promise: Promise) {
    guard !disposed, UIApplication.shared.applicationState != .background, central?.state == .poweredOn else { promise.reject("BLUETOOTH_UNAVAILABLE", "Bluetooth no está disponible para conectar."); return }
    guard selected == nil, desiredID == nil, connectPromise == nil, readPromise == nil else { promise.reject("BUSY", "Ya hay una operación del brazalete en curso."); return }
    guard let peripheral = discovered[id], UUID(uuidString: id) != nil else { promise.reject("DEVICE_NOT_FOUND", "Busca otra vez y selecciona un brazalete de la lista."); return }
    stopScan()
    cancelOtherRestored(except: id)
    generation += 1
    let token = generation
    selected = peripheral; desiredID = peripheral.identifier; selectedName = discoveredNames[id] ?? "Brazalete compatible"
    connectPromise = promise; ready = false; reconnectApproved = false; reconnectAttempt = 0
    state("connecting")
    let deadline = DispatchWorkItem { [weak self] in
      guard let self, self.generation == token, !self.ready else { return }
      self.fail("CONNECT_TIMEOUT", "El brazalete no completó la conexión. Acércalo y vuelve a buscar.")
    }
    connectionDeadline = deadline
    DispatchQueue.main.asyncAfter(deadline: .now() + 15, execute: deadline)
    central?.connect(peripheral, options: nil)
  }

  /** Only the JS owner session calls this after validating a saved link. No scan
   * or name matching can substitute another device for that approved UUID. */
  func resumeConnection(_ id: String, name: String, _ promise: Promise) {
    guard !disposed, KJVCodec.isAvailable(), let identifier = UUID(uuidString: id) else { promise.reject("DEVICE_NOT_FOUND", "El vínculo del brazalete no es válido."); return }
    guard CBManager.authorization != .denied, CBManager.authorization != .restricted else { promise.reject("PERMISSION_DENIED", "Permite Bluetooth para Klini en Ajustes."); return }
    if let wanted = desiredID, wanted != identifier { promise.reject("BUSY", "Desconecta el brazalete anterior para cambiar de equipo."); return }
    stopScan()
    ensureCentral()
    guard let manager = central else { promise.reject("BLUETOOTH_UNAVAILABLE", "Bluetooth no está disponible."); return }
    desiredID = identifier
    selectedName = String(name.trimmingCharacters(in: .whitespacesAndNewlines).prefix(80))
    if selectedName?.isEmpty != false { selectedName = selected?.name ?? "JC Vital V8" }
    reconnectApproved = true
    if ready && selected?.state == .connected { state("connected"); promise.resolve(); return }
    ready = false
    if manager.state == .poweredOn { requestReconnect() }
    else { state("disconnected", code: manager.state == .poweredOff ? "BLUETOOTH_OFF" : "BLUETOOTH_PENDING") }
    // Accepted intent is distinct from a connected, notification-ready channel.
    promise.resolve()
  }

  private func cancelOtherRestored(except id: String) {
    for (key, peripheral) in restored where key != id {
      peripheral.delegate = nil
      central?.cancelPeripheralConnection(peripheral)
    }
    restored.removeAll()
  }

  private func requestReconnect() {
    guard !disposed, reconnectApproved, !ready, let identifier = desiredID, let manager = central, manager.state == .poweredOn else { return }
    reconnectDeadline?.cancel(); reconnectDeadline = nil
    // Peripheral lookup is deferred until poweredOn, including a cold launch
    // where the saved UUID arrives before CoreBluetooth finishes initializing.
    guard let peripheral = restored[identifier.uuidString] ?? manager.retrievePeripherals(withIdentifiers: [identifier]).first ?? selected else {
      reconnectApproved = false
      state("error", code: "DEVICE_NOT_FOUND", message: "Busca el brazalete una vez para restablecer el vínculo con este iPhone.")
      return
    }
    cancelOtherRestored(except: identifier.uuidString)
    if peripheral !== selected { selected?.delegate = nil; selected = peripheral; discovering = false }
    peripheral.delegate = self
    // A foreground transition can race a channel reset. Wait for its actual
    // disconnect callback before issuing a new connection for this UUID.
    guard peripheral.state != .disconnecting else { return }
    state("connecting")
    if peripheral.state == .connected { beginDiscovery(peripheral) }
    else if peripheral.state != .connecting { central?.connect(peripheral, options: nil) }
    // A pending CoreBluetooth connection deliberately has no artificial
    // timeout: iOS can complete it when this exact device returns in range.
  }

  private func scheduleReconnect(_ code: String, _ message: String, cancelLink: Bool = false) {
    guard reconnectApproved, desiredID != nil else { fail(code, message); return }
    generation += 1
    ready = false; discovering = false
    clearWriteFence()
    connectionDeadline?.cancel(); connectionDeadline = nil
    abortRead(code, message)
    recordingTransaction?.cancel(code: code, message: "Se perdió la conexión antes de confirmar la configuración.")
    writeCharacteristic = nil; notifyCharacteristic = nil
    state("disconnected", code: code, message: message)
    reconnectDeadline?.cancel(); reconnectDeadline = nil
    if cancelLink, let selected, selected.state == .connected || selected.state == .connecting {
      central?.cancelPeripheralConnection(selected)
      return
    }
    guard central?.state == .poweredOn else { return }
    let delay = min(60.0, pow(2.0, Double(min(reconnectAttempt, 5))))
    reconnectAttempt += 1
    let token = generation
    let retry = DispatchWorkItem { [weak self] in
      guard let self, self.generation == token else { return }
      self.requestReconnect()
    }
    reconnectDeadline = retry
    DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: retry)
  }

  private func beginDiscovery(_ peripheral: CBPeripheral) {
    guard peripheral === selected, peripheral.state == .connected, !discovering else { return }
    discovering = true
    connectionDeadline?.cancel()
    let token = generation
    let deadline = DispatchWorkItem { [weak self] in
      guard let self, self.generation == token, !self.ready else { return }
      if self.reconnectApproved { self.scheduleReconnect("CONNECT_TIMEOUT", "Restableciendo el canal del brazalete.", cancelLink: true) }
      else { self.fail("CONNECT_TIMEOUT", "El brazalete no completó la conexión. Acércalo y vuelve a buscar.") }
    }
    connectionDeadline = deadline
    DispatchQueue.main.asyncAfter(deadline: .now() + 15, execute: deadline)
    peripheral.delegate = self
    peripheral.discoverServices([serviceID])
  }

  func readLatest(_ promise: Promise) {
    guard !disposed, ready, let peripheral = selected, peripheral.state == .connected, UIApplication.shared.applicationState != .background else { promise.reject("NOT_CONNECTED", "Conecta el brazalete antes de consultar sus registros."); return }
    guard readPromise == nil, recordingTransaction == nil, inFlightWrite == nil else { promise.reject("BUSY", "La consulta o configuración del brazalete sigue en curso."); return }
    readPromise = promise
    readWarning = nil
    commands = [("battery", 9), ("heart-rate", 29), ("steps", 25), ("sleep", 27), ("oxygen", 45), ("temperature", 48)]
    nextRead()
  }

  private func nextRead() {
    readDeadline?.cancel(); writeDeadline?.cancel()
    currentRead = nil; waitingWrite = false; responseEnded = false; responseCount = 0
    guard readPromise != nil else { return }
    guard !commands.isEmpty else {
      let pending = readPromise, warning = readWarning
      readPromise = nil; readWarning = nil
      if let warning { pending?.reject(warning.code, warning.message) }
      else { pending?.resolve() }
      return
    }
    guard ready, let peripheral = selected, let characteristic = writeCharacteristic else { abortRead("NOT_CONNECTED", "Se perdió la conexión del brazalete."); return }
    let request = commands.removeFirst()
    guard let data = KJVCodec.readCommand(kind: request.kind), data.count > 0, data.count <= peripheral.maximumWriteValueLength(for: .withResponse) else { readFailed("SDK_COMMAND", "El SDK no pudo preparar la consulta."); return }
    currentRead = request; waitingWrite = true
    let token = generation
    let writeTimer = DispatchWorkItem { [weak self] in
      guard let self, self.generation == token, self.waitingWrite else { return }
      self.readFailed("WRITE_TIMEOUT", "El brazalete no confirmó la consulta. La conexión sigue disponible para reintentar.")
    }
    writeDeadline = writeTimer
    DispatchQueue.main.asyncAfter(deadline: .now() + 5, execute: writeTimer)
    let readTimer = DispatchWorkItem { [weak self] in
      guard let self, self.generation == token, self.currentRead?.kind == request.kind else { return }
      // An empty/nonresponding category must not prevent later independent
      // categories from being queried. Only advance after the actual GATT ACK;
      // an outstanding write retains its fence and transport recovery deadline.
      guard !self.waitingWrite else {
        self.readFailed("READ_TIMEOUT", "El brazalete no confirmó la consulta. La conexión se conserva.")
        return
      }
      self.readWarning = ("READ_TIMEOUT", "El brazalete no envió todos los registros. Se consultaron los demás parámetros y se conserva la conexión.")
      self.nextRead()
    }
    readDeadline = readTimer
    DispatchQueue.main.asyncAfter(deadline: .now() + 10, execute: readTimer)
    do {
      try sendGattWrite(data, peripheral: peripheral, characteristic: characteristic) { [weak self] error in
        guard let self, self.generation == token, self.currentRead?.kind == request.kind, self.readPromise != nil else { return }
        if error != nil { self.readFailed("WRITE_FAILED", "El brazalete no confirmó la consulta. La conexión se conserva para reintentar."); return }
        self.waitingWrite = false; self.writeDeadline?.cancel(); self.writeDeadline = nil
        if self.responseEnded { self.nextRead() }
      }
    } catch { readFailed("WRITE_FAILED", "No se pudo enviar la consulta al brazalete.") }
  }

  private func sendGattWrite(_ data: Data, peripheral: CBPeripheral, characteristic: CBCharacteristic, acknowledged: @escaping (Error?) -> Void) throws {
    guard inFlightWrite == nil else { throw JCVitalRecordingError(code: "BUSY", message: "Espera la confirmación de la operación anterior.") }
    inFlightWrite = acknowledged
    gattWriteGeneration += 1
    let token = gattWriteGeneration
    let deadline = DispatchWorkItem { [weak self] in
      guard let self, self.gattWriteGeneration == token, self.inFlightWrite != nil else { return }
      // The actual GATT write stalled, rather than merely a metric response.
      // Reset that channel before a future write can own an acknowledgement.
      self.clearWriteFence()
      self.scheduleReconnect("GATT_WRITE_TIMEOUT", "Restableciendo el canal del brazalete.", cancelLink: true)
    }
    gattWriteDeadline = deadline
    DispatchQueue.main.asyncAfter(deadline: .now() + 6, execute: deadline)
    peripheral.writeValue(data, for: characteristic, type: .withResponse)
  }

  private func clearWriteFence() {
    gattWriteGeneration += 1
    gattWriteDeadline?.cancel(); gattWriteDeadline = nil
    inFlightWrite = nil
  }

  private func abortRead(_ code: String, _ message: String) {
    readDeadline?.cancel(); writeDeadline?.cancel()
    readDeadline = nil; writeDeadline = nil
    let pending = readPromise
    readPromise = nil; currentRead = nil; commands.removeAll()
    readWarning = nil
    waitingWrite = false; responseEnded = false; responseCount = 0
    pending?.reject(code, message)
  }

  private func readFailed(_ code: String, _ message: String) {
    abortRead(code, message)
    if ready { state("connected", code: code, message: message) }
  }

  func getRecordingSettings(_ promise: Promise) { beginRecordingTransaction(promise, minutes: nil) }
  func setRecordingInterval(_ minutes: Int, _ promise: Promise) { beginRecordingTransaction(promise, minutes: minutes) }
  func cancelRecordingSettings() {
    // Cancel only the logical settings transaction. Its original write ACK
    // remains fenced until CoreBluetooth acknowledges it or the channel resets.
    recordingTransaction?.cancel(code: "CANCELLED", message: "La consulta o configuración del brazalete se canceló.")
  }

  private func beginRecordingTransaction(_ promise: Promise, minutes: Int?) {
    guard !disposed, ready, selected?.state == .connected, UIApplication.shared.applicationState != .background else { promise.reject("NOT_CONNECTED", "Conecta el brazalete y abre Klini para configurar sus registros."); return }
    guard readPromise == nil, recordingTransaction == nil, inFlightWrite == nil else { promise.reject("BUSY", "Espera a que termine la operación actual del brazalete."); return }
    if let minutes, ![5, 15, 30, 60].contains(minutes) { promise.reject("INVALID_INTERVAL", "Elige un intervalo de 5, 15, 30 o 60 minutos."); return }
    let transaction = JCVitalRecordingTransaction(send: { [weak self] data in
      guard let self, self.ready, let peripheral = self.selected, peripheral.state == .connected, let writer = self.writeCharacteristic,
        data.count > 0, data.count <= peripheral.maximumWriteValueLength(for: .withResponse) else {
        throw JCVitalRecordingError(code: "NOT_CONNECTED", message: "Se perdió el canal del brazalete antes de confirmar la configuración.")
      }
      guard let activeTransaction = self.recordingTransaction else { throw JCVitalRecordingError(code: "CANCELLED", message: "La configuración se canceló.") }
      try self.sendGattWrite(data, peripheral: peripheral, characteristic: writer) { error in activeTransaction.didWrite(error: error) }
    }, completion: { [weak self] result in
      self?.recordingTransaction = nil
      switch result {
      case .success(let settings): promise.resolve(settings)
      case .failure(let error): promise.reject(error.code, error.message)
      }
    })
    recordingTransaction = transaction
    if let minutes { transaction.startSet(minutes: minutes) } else { transaction.startRead() }
  }

  func disconnect() {
    guard !disposed else { return }
    terminate()
    state("disconnected")
  }

  func dispose() { terminate(); disposed = true }

  private func terminate() {
    reconnectApproved = false; reconnectAttempt = 0
    reconnectDeadline?.cancel(); reconnectDeadline = nil
    clearWriteFence()
    recordingTransaction?.cancel(code: "CANCELLED", message: "Configuración cancelada antes de confirmarla.")
    generation += 1
    scanDeadline?.cancel(); connectionDeadline?.cancel(); writeDeadline?.cancel(); readDeadline?.cancel()
    scanDeadline = nil; connectionDeadline = nil; writeDeadline = nil; readDeadline = nil
    scanStart?.reject("CANCELLED", "Búsqueda cancelada.")
    connectPromise?.reject("CANCELLED", "Conexión cancelada.")
    readPromise?.reject("CANCELLED", "Consulta cancelada.")
    scanStart = nil; connectPromise = nil; readPromise = nil
    scanning = false; scanWanted = false; ready = false; discovering = false
    central?.stopScan()
    for peripheral in restored.values { peripheral.delegate = nil; central?.cancelPeripheralConnection(peripheral) }
    restored.removeAll()
    selected?.delegate = nil
    if let selected { central?.cancelPeripheralConnection(selected) }
    // Discard this manager to isolate any late delegate callbacks from a later session.
    central?.delegate = nil; central = nil
    selected = nil; desiredID = nil; selectedName = nil; writeCharacteristic = nil; notifyCharacteristic = nil
    currentRead = nil; commands.removeAll(); waitingWrite = false; responseEnded = false; responseCount = 0
    readWarning = nil
    discovered.removeAll(); discoveredNames.removeAll()
  }

  private func fail(_ code: String, _ message: String) {
    scanStart?.reject(code, message); scanStart = nil
    connectPromise?.reject(code, message); connectPromise = nil
    readPromise?.reject(code, message); readPromise = nil
    terminate()
    state("error", code: code, message: message)
  }

  private func state(_ status: String, code: String? = nil, message: String? = nil) {
    guard !disposed else { return }
    currentStatus = status; lastCode = code
    var body = connectionState()
    body["status"] = status
    if let selected { body["deviceId"] = selected.identifier.uuidString }
    if let selectedName { body["deviceName"] = selectedName }
    if let code { body["code"] = code }
    if let message { body["message"] = message }
    emit("onState", body)
  }

  func centralManagerDidUpdateState(_ manager: CBCentralManager) {
    guard !disposed, manager === central else { return }
    switch manager.state {
    case .poweredOn:
      beginScan()
      if reconnectApproved && !ready { requestReconnect() }
    case .poweredOff:
      if reconnectApproved { scheduleReconnect("BLUETOOTH_OFF", "Enciende Bluetooth para restablecer el brazalete.") }
      else if scanWanted || selected != nil { fail("BLUETOOTH_OFF", "Bluetooth se apagó. Vuelve a encenderlo para conectar.") }
    case .unauthorized: fail("PERMISSION_DENIED", "Permite Bluetooth para Klini en Ajustes del iPhone.")
    case .unsupported: fail("UNSUPPORTED", "Bluetooth LE no está disponible en este dispositivo.")
    case .resetting:
      if reconnectApproved { scheduleReconnect("BLUETOOTH_RESET", "Bluetooth se está restableciendo.") }
      else if scanWanted || selected != nil { fail("BLUETOOTH_RESET", "Bluetooth se reinició. Vuelve a buscar el brazalete.") }
    default: break
    }
  }

  func centralManager(_ manager: CBCentralManager, willRestoreState dict: [String: Any]) {
    guard !disposed, manager === central else { return }
    manager.stopScan()
    let peripherals = dict[CBCentralManagerRestoredStatePeripheralsKey] as? [CBPeripheral] ?? []
    for peripheral in peripherals {
      peripheral.delegate = nil
      if restored.count < 25 { restored[peripheral.identifier.uuidString] = peripheral }
      else { manager.cancelPeripheralConnection(peripheral) }
    }
    // No selection, ready state or SDK query is inferred from restored state.
    if reconnectApproved, desiredID != nil, manager.state == .poweredOn { requestReconnect() }
  }

  func centralManager(_ manager: CBCentralManager, didDiscover peripheral: CBPeripheral, advertisementData: [String: Any], rssi RSSI: NSNumber) {
    guard !disposed, manager === central, scanning, scanWanted, UIApplication.shared.applicationState != .background else { return }
    let advertised = advertisementData[CBAdvertisementDataLocalNameKey] as? String
    let names = [advertised, peripheral.name].compactMap { $0 }.map { $0.uppercased().filter { $0.isLetter || $0.isNumber } }
    let namedCandidate = names.contains { $0.hasPrefix("JCV8") || $0.hasPrefix("JCVITAL") }
    let advertisedServices = (advertisementData[CBAdvertisementDataServiceUUIDsKey] as? [CBUUID] ?? [])
      + (advertisementData[CBAdvertisementDataOverflowServiceUUIDsKey] as? [CBUUID] ?? [])
      + Array((advertisementData[CBAdvertisementDataServiceDataKey] as? [CBUUID: Data] ?? [:]).keys)
    guard namedCandidate || advertisedServices.contains(serviceID) else { return }
    publishCandidate(peripheral, advertisedName: advertised, rssi: RSSI)
  }

  func centralManager(_ manager: CBCentralManager, didConnect peripheral: CBPeripheral) {
    guard !disposed, manager === central, peripheral === selected else { return }
    beginDiscovery(peripheral)
  }

  func centralManager(_ manager: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
    guard manager === central, peripheral === selected else { return }
    if reconnectApproved { scheduleReconnect("CONNECT_FAILED", "Esperando el brazalete para restablecer la conexión.") }
    else { fail("CONNECT_FAILED", "No se pudo conectar el brazalete. Vuelve a buscarlo cerca del iPhone.") }
  }

  func centralManager(_ manager: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
    guard manager === central, peripheral === selected else { return }
    if reconnectApproved { scheduleReconnect("LINK_LOST", "Reconectando con tu brazalete.") }
    else { terminate(); state("disconnected") }
  }

  func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
    guard !disposed, peripheral === selected else { return }
    if error != nil, reconnectApproved { scheduleReconnect("SERVICE_FAILED", "Restableciendo el canal del brazalete.", cancelLink: true); return }
    guard error == nil, let service = peripheral.services?.first(where: { $0.uuid == serviceID }) else { fail("SERVICE_MISSING", "El dispositivo no ofrece el servicio compatible del brazalete."); return }
    peripheral.discoverCharacteristics([writeID, notifyID], for: service)
  }

  func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
    guard !disposed, peripheral === selected, service.uuid == serviceID else { return }
    if error != nil, reconnectApproved { scheduleReconnect("CHARACTERISTICS_FAILED", "Restableciendo el canal del brazalete.", cancelLink: true); return }
    guard error == nil,
      let writer = service.characteristics?.first(where: { $0.uuid == writeID }), writer.properties.contains(.write),
      let notifier = service.characteristics?.first(where: { $0.uuid == notifyID }), notifier.properties.contains(.notify) || notifier.properties.contains(.indicate)
    else { fail("CHARACTERISTICS_MISSING", "El dispositivo no tiene los canales de consulta esperados."); return }
    writeCharacteristic = writer; notifyCharacteristic = notifier
    if notifier.isNotifying { markReady() }
    else { peripheral.setNotifyValue(true, for: notifier) }
  }

  func peripheral(_ peripheral: CBPeripheral, didUpdateNotificationStateFor characteristic: CBCharacteristic, error: Error?) {
    guard !disposed, peripheral === selected, characteristic === notifyCharacteristic else { return }
    guard error == nil, characteristic.isNotifying else {
      if reconnectApproved { scheduleReconnect("NOTIFY_FAILED", "Restableciendo la recepción del brazalete.", cancelLink: true) }
      else { fail("NOTIFY_FAILED", "No se pudo habilitar la recepción de registros.") }
      return
    }
    markReady()
  }

  private func markReady() {
    guard !disposed, selected?.state == .connected, notifyCharacteristic?.isNotifying == true else { return }
    connectionDeadline?.cancel(); connectionDeadline = nil
    reconnectDeadline?.cancel(); reconnectDeadline = nil
    ready = true; discovering = false; reconnectApproved = true; reconnectAttempt = 0
    state("connected")
    connectPromise?.resolve(); connectPromise = nil
  }

  func peripheral(_ peripheral: CBPeripheral, didWriteValueFor characteristic: CBCharacteristic, error: Error?) {
    guard !disposed, peripheral === selected, characteristic === writeCharacteristic, let acknowledged = inFlightWrite else { return }
    // Release before invoking the original owner; a valid helper may now send
    // its next command. Cancelled owners ignore this ACK without advancing.
    clearWriteFence()
    acknowledged(error)
  }

  func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
    guard !disposed, ready, peripheral === selected, characteristic === notifyCharacteristic, UIApplication.shared.applicationState != .background else { return }
    if let transaction = recordingTransaction {
      if error != nil { transaction.cancel(code: "NOTIFY_FAILED", message: "No se pudo confirmar la configuración del brazalete.") }
      else if let bytes = characteristic.value { transaction.receive(bytes) }
      return
    }
    guard let request = currentRead, readPromise != nil else { return }
    guard error == nil, let bytes = characteristic.value,
      let parsed = KJVCodec.parse(data: bytes), let type = parsed["dataType"] as? NSNumber,
      type.intValue == request.type, let payload = parsed["payload"] as? [String: Any]
    else { return }
    responseCount += 1
    emit("onPacket", ["kind": request.kind, "payload": payload, "deviceId": peripheral.identifier.uuidString, "deviceName": selectedName ?? "Brazalete compatible", "receivedAt": timestamp.string(from: Date())])
    // The SDK's first batch is at most50 responses. No continuation or delete is sent.
    responseEnded = (parsed["dataEnd"] as? NSNumber)?.boolValue == true || responseCount >= 50
    if responseEnded && !waitingWrite { nextRead() }
  }
}
