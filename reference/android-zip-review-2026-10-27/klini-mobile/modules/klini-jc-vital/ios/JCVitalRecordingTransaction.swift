import Foundation

struct JCVitalRecordingError: Error, LocalizedError {
  let code: String
  let message: String
  var errorDescription: String? { message }
}

/// One bounded control transaction. It never starts a measurement, reads medical
/// history, logs packets, changes a clock or disconnects the peripheral.
final class JCVitalRecordingTransaction {
  private enum Phase { case set, get }
  private let send: (Data) throws -> Void
  private let completion: (Result<[String: Any], JCVitalRecordingError>) -> Void
  private var phase = Phase.get
  private var currentType = 1
  private var expectedMinutes: Int?
  private var values: [String: Any] = [:]
  private var started = false
  private var finished = false
  private var writeAcknowledged = false
  private var pendingResponse: [String: Any]?
  private var timer: DispatchWorkItem?
  private var timeoutGeneration = 0
  private var mayHaveChangedDevice = false

  init(send: @escaping (Data) throws -> Void, completion: @escaping (Result<[String: Any], JCVitalRecordingError>) -> Void) {
    self.send = send
    self.completion = completion
  }

  func startRead() { start(minutes: nil) }
  func startSet(minutes: Int) {
    guard [5, 15, 30, 60].contains(minutes) else {
      finishFailure(code: "INVALID_INTERVAL", message: "Elige una frecuencia de 5, 15, 30 o 60 minutos.")
      return
    }
    start(minutes: minutes)
  }

  private func start(minutes: Int?) {
    guard !started, !finished else { return }
    started = true
    expectedMinutes = minutes
    currentType = 1
    phase = minutes == nil ? .get : .set
    sendCurrent()
  }

  private func sendCurrent() {
    guard !finished else { return }
    timer?.cancel()
    timeoutGeneration += 1
    pendingResponse = nil
    writeAcknowledged = false
    let bytes = phase == .set
      ? KJVCodec.monitoringSetCommand(minutes: expectedMinutes ?? 0, dataType: currentType)
      : KJVCodec.monitoringReadCommand(dataType: currentType)
    guard let bytes, bytes.count == 16 else {
      finishFailure(code: "SDK_COMMAND", message: "El SDK no pudo preparar la configuración del brazalete.")
      return
    }
    // Set may already reach the device even if its acknowledgement is lost.
    if phase == .set { mayHaveChangedDevice = true }
    armTimeout(seconds: 5, code: "SETTINGS_WRITE_TIMEOUT", message: "El brazalete no confirmó la solicitud de configuración.")
    do { try send(bytes) }
    catch { finishFailure(code: "SETTINGS_WRITE_FAILED", message: "No se pudo enviar la configuración al brazalete.") }
  }

  func didWrite(error: Error?) {
    guard started, !finished, !writeAcknowledged else { return }
    guard error == nil else {
      finishFailure(code: "SETTINGS_WRITE_FAILED", message: "El brazalete no recibió la solicitud de configuración.")
      return
    }
    writeAcknowledged = true
    if let response = pendingResponse { advance(response); return }
    armTimeout(seconds: 10, code: "SETTINGS_RESPONSE_TIMEOUT", message: "No se pudo confirmar la configuración del brazalete.")
  }

  func receive(_ data: Data) {
    guard started, !finished, let decoded = KJVCodec.parseMonitoring(data: data) as? [String: Any] else { return }
    if phase == .set {
      guard decoded["operation"] as? String == "set" else { return }
    } else {
      guard decoded["operation"] as? String == "get", decoded["dataType"] as? Int == currentType else { return }
    }
    // A response can race CoreBluetooth's write callback. Never send the next
    // command until the previous response-write is acknowledged.
    if !writeAcknowledged { pendingResponse = decoded; return }
    advance(decoded)
  }

  private func advance(_ response: [String: Any]) {
    guard !finished else { return }
    timer?.cancel()
    timeoutGeneration += 1
    pendingResponse = nil
    if phase == .set { phase = .get; sendCurrent(); return }
    guard let settings = response["settings"] as? [String: Any] else {
      finishFailure(code: "SETTINGS_RESPONSE_INVALID", message: "No se pudo interpretar la configuración del brazalete.")
      return
    }
    if let minutes = expectedMinutes {
      guard settings["mode"] as? Int == 2, settings["intervalMinutes"] as? Int == minutes,
        settings["startTime"] as? String == "00:00", settings["endTime"] as? String == "23:59",
        settings["weekMask"] as? Int == 127 else {
        finishFailure(code: "SETTINGS_NOT_CONFIRMED", message: "El brazalete no confirmó la frecuencia elegida.")
        return
      }
    }
    let keys = ["heartRate", "oxygen", "temperature"]
    values[keys[currentType - 1]] = settings
    currentType += 1
    if currentType > 3 {
      finished = true
      completion(.success(values))
    } else {
      phase = expectedMinutes == nil ? .get : .set
      sendCurrent()
    }
  }

  func cancel(code: String, message: String) { finishFailure(code: code, message: message) }

  private func armTimeout(seconds: Double, code: String, message: String) {
    timer?.cancel()
    timeoutGeneration += 1
    let token = timeoutGeneration
    let deadline = DispatchWorkItem { [weak self] in
      guard let self, self.timeoutGeneration == token, !self.finished else { return }
      self.finishFailure(code: code, message: message)
    }
    timer = deadline
    DispatchQueue.main.asyncAfter(deadline: .now() + seconds, execute: deadline)
  }

  private func finishFailure(code: String, message: String) {
    guard !finished else { return }
    finished = true
    timer?.cancel()
    timeoutGeneration += 1
    timer = nil
    pendingResponse = nil
    let detail = mayHaveChangedDevice ? " El equipo podría conservar cambios parciales; vuelve a consultar su configuración." : ""
    completion(.failure(JCVitalRecordingError(code: code, message: message + detail)))
  }
}
