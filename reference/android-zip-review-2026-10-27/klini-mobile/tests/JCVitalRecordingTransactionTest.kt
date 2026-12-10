package expo.modules.klinijcvital

private class Clock {
  data class Job(val delay: Long, val action: () -> Unit, var cancelled: Boolean = false)
  val jobs = mutableListOf<Job>()
  fun schedule(delay: Long, action: () -> Unit): () -> Unit {
    val job = Job(delay, action)
    jobs += job
    return { job.cancelled = true }
  }
  fun expire() { jobs.last { !it.cancelled }.action() }
}
private fun command(type: Int, setting: Boolean, minutes: Int = 15) = ByteArray(16).apply {
  this[0] = (if (setting) 0x2A else 0x2B).toByte()
  this[1] = (if (setting) 2 else type).toByte()
  if (setting) { this[4] = 0x23; this[5] = 0x59; this[6] = 127; this[7] = minutes.toByte(); this[9] = type.toByte() }
}
private fun response(type: Int, minutes: Int = 15, mode: Int = 2) = ByteArray(16).apply {
  this[0] = 0x2B; this[1] = mode.toByte(); this[4] = 0x23; this[5] = 0x59; this[6] = 127
  this[7] = (minutes and 255).toByte(); this[8] = (minutes shr 8).toByte(); this[9] = type.toByte()
}
private class Fixture {
  val clock = Clock()
  val writes = mutableListOf<ByteArray>()
  var result: Map<String, Any>? = null
  var error: JCVitalRecordingFailure? = null
  var finishes = 0
  val operation = JCVitalRecordingTransaction(
    send = { writes += it }, readCommand = { command(it, false) }, setCommand = { type, minutes -> command(type, true, minutes) },
    schedule = clock::schedule, completion = { values, failure -> result = values; error = failure; finishes++ }
  )
  fun get(type: Int, minutes: Int = 15) { operation.didWrite(true); operation.receive(response(type, minutes)) }
  fun setAck() { operation.didWrite(true); operation.receive(byteArrayOf(0x2A)) }
}

fun main() {
  var passed = 0
  fun test(name: String, action: () -> Unit) { action(); passed++; println("PASS $name") }
  test("bounded control decoder and documented BCD/LE16 fields") {
    val parsed = JCVitalRecordingCodec.parse(response(2, 300))!!
    val settings = parsed["settings"] as Map<*, *>
    check(parsed["dataType"] == 2 && settings["intervalMinutes"] == 300 && settings["endTime"] == "23:59" && settings["weekMask"] == 127)
    check(JCVitalRecordingCodec.parse(byteArrayOf(0x2A))!!["operation"] == "set")
    check(JCVitalRecordingCodec.parse(response(1, 0, 0)) != null)
    check(JCVitalRecordingCodec.parse(ByteArray(513)) == null && JCVitalRecordingCodec.parse(ByteArray(0)) == null)
    check(JCVitalRecordingCodec.parse(response(1).copyOf(9)) == null)
    check(JCVitalRecordingCodec.parse(response(4)) == null && JCVitalRecordingCodec.parse(response(1, mode = 3)) == null)
    check(JCVitalRecordingCodec.parse(response(1).apply { this[2] = 0x2A }) == null)
    check(JCVitalRecordingCodec.parse(response(1).apply { this[3] = 0x60 }) == null)
    check(JCVitalRecordingCodec.parse(response(1).apply { this[6] = 0x80.toByte() }) == null)
    check(JCVitalRecordingCodec.parse(byteArrayOf(0x55, 0)) == null)
  }
  test("three typed reads serialize and retain unrelated notifications") {
    val f = Fixture(); f.operation.startRead(); check(f.writes.size == 1)
    f.operation.receive(response(2)); check(f.writes.size == 1)
    f.get(1); check(f.writes.size == 2 && f.result == null)
    f.get(2); f.get(3)
    check(f.finishes == 1 && f.error == null && f.result!!.keys == setOf("heartRate", "oxygen", "temperature"))
  }
  test("six settings commands require typed readback for every metric") {
    val f = Fixture(); f.operation.startSet(30)
    for (type in 1..3) { f.setAck(); check(f.result == null); f.get(type, 30) }
    check(f.writes.size == 6 && f.finishes == 1 && f.error == null)
    check(f.writes.map { it[0].toInt() and 255 } == listOf(42,43,42,43,42,43))
  }
  test("notification before write acknowledgement cannot advance queue") {
    val f = Fixture(); f.operation.startSet(15)
    f.operation.receive(byteArrayOf(0x2A)); check(f.writes.size == 1)
    f.operation.didWrite(true); check(f.writes.size == 2)
    f.operation.receive(response(1)); check(f.writes.size == 2)
    f.operation.didWrite(true); check(f.writes.size == 3)
  }
  test("mismatching frequency never resolves and reports possible partial changes") {
    val f = Fixture(); f.operation.startSet(5); f.setAck(); f.get(1, 15)
    check(f.finishes == 1 && f.result == null && f.error!!.code == "SETTINGS_NOT_CONFIRMED" && "parciales" in f.error!!.message)
    val count = f.writes.size; f.operation.receive(response(1, 5)); f.operation.didWrite(true); check(f.writes.size == count && f.finishes == 1)
  }
  test("all-day repeat and mode are part of confirmation") {
    for (change in 0..2) {
      val f = Fixture(); f.operation.startSet(15); f.setAck(); f.operation.didWrite(true)
      f.operation.receive(response(1).apply { when(change) { 0 -> this[1] = 1; 1 -> this[4] = 0x22; else -> this[6] = 63 } })
      check(f.error!!.code == "SETTINGS_NOT_CONFIRMED" && f.result == null)
    }
  }
  test("lost response and lost GATT write acknowledgement remain distinct") {
    val f = Fixture(); f.operation.startRead(); f.operation.didWrite(true); f.clock.expire()
    check(f.error!!.code == "SETTINGS_RESPONSE_TIMEOUT" && "parciales" !in f.error!!.message)
    val g = Fixture(); g.operation.startSet(15); g.clock.expire()
    check(g.error!!.code == "SETTINGS_WRITE_TIMEOUT" && "parciales" in g.error!!.message)
  }
  test("cancelled timers cannot fail a later command") {
    val f = Fixture(); f.operation.startRead(); val old = f.clock.jobs.last(); f.get(1); old.action()
    check(f.finishes == 0 && f.writes.size == 2)
    f.get(2); f.get(3); old.action(); check(f.finishes == 1 && f.error == null)
  }
  test("explicit cancellation rejects once and invalidates late callbacks") {
    val f = Fixture(); f.operation.startRead(); f.operation.cancel("CANCELLED", "Cancelada")
    f.operation.didWrite(true); f.operation.receive(response(1)); f.clock.jobs.forEach { it.action() }
    check(f.finishes == 1 && f.writes.size == 1 && f.error!!.code == "CANCELLED")
  }
  test("invalid product interval never sends a command") {
    for (minutes in listOf(-1,0,1,10,120,65536)) { val f=Fixture(); f.operation.startSet(minutes); check(f.writes.isEmpty() && f.error!!.code == "INVALID_INTERVAL") }
  }
  test("failed SDK command is rejected before transport and cannot change BLE") {
    var failure: JCVitalRecordingFailure? = null; var sent = 0
    val op = JCVitalRecordingTransaction({sent++},{ByteArray(16)},{_,_->null},{_,_->{}},{_,error->failure=error})
    op.startRead(); check(sent == 0 && failure!!.code == "SDK_COMMAND")
  }
  test("failed write and second start have no duplicate completion") {
    val f=Fixture(); f.operation.startRead(); f.operation.startSet(15); f.operation.didWrite(false); f.operation.didWrite(false)
    check(f.writes.size == 1 && f.finishes == 1 && f.error!!.code == "SETTINGS_WRITE_FAILED")
  }
  println("{\"passed\":$passed,\"failed\":0,\"scope\":\"Pure Kotlin control decoder and transaction. No vendor SDK, BLE or Android runtime executed.\"}")
}
