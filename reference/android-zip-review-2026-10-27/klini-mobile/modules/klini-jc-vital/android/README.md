# Klini JC Vital Android bridge

Local Expo SDK 58 module: `expo.modules.klinijcvital.KliniJCVitalModule`, exported to JavaScript as `KliniJCVital`. The module uses Android's BLE APIs and the user-provided V8 SDK's command builders/parser. It does not include the vendor's demonstration BLE implementation or its dependencies.

## Scope and transport

- Explicit foreground scan: FFF0 service UUID, 10 seconds, at most 25 device IDs. Selection must come from this scan; arbitrary addresses and automatic reconnection are rejected.
- Service `0000fff0-0000-1000-8000-00805f9b34fb`; write characteristic FFF6; notification characteristic FFF7; CCCD 2902.
- Before service discovery, the transport requests MTU 153, as referenced by the vendor demo, to receive larger history/sleep packets. Android 14 and later may negotiate MTU 517 for the first request. A rejected MTU request falls back to normal discovery; an uncompleted setup remains bounded by the connection timeout. This changes the current BLE transport size, not device settings.
- Connection resolves after successful service validation and the CCCD write acknowledgement. Connect timeout: 15 seconds. Characteristic writes are serialized, require responses, and time out after 5 seconds.
- Android 12+: explicitly request nearby-device scan/connect permissions. Android 11 and earlier: explicitly request fine location and require enabled location services for BLE scanning. The module never enables Bluetooth itself.
- Leaving the foreground or destroying the module stops scanning, closes GATT, rejects pending session operations, and clears identifiers, queues and receive state. Old callbacks are ignored using both GATT identity and session generation.
- No storage, server transfer, background service, firmware, OTA/DFU, clock/configuration changes, record deletion, calibration, streaming, or starting a physical measurement. Scanning and GATT notification registration are the only setup operations.

## Read contract

`readLatest()` is the historical internal method name. It queues these six read-only SDK commands with mode `0` and no date filter:

| Kind | SDK method | Command | SDK data type |
| --- | --- | --- | --- |
| Battery | `GetDeviceBatteryLevel()` | `0x13` | `9` |
| Heart rate | `GetStaticHRWithMode(0, "")` | `0x55` | `28` |
| Steps | `GetTotalActivityDataWithMode(0, "")` | `0x51` | `24` |
| Sleep | `GetDetailSleepDataWithMode(0, "")` | `0x53` | `26` |
| Oxygen | `Oxygen_data(0, "")` | `0x66` | `68` |
| Temperature | `GetTemperature_historyData(0, "")` | `0x62` | `59` |

The generated command's length, opcode and mode byte are checked before transmission. Dynamic-heart-rate data type `27` is accepted if returned, but no dynamic/realtime measurement command is sent.

The promise resolves when all six writes are acknowledged, not when history synchronization completes. Historical responses may be partial: the vendor demo requests continuation mode `2` after up to 50 packets when `dataEnd` is false. This first integration intentionally sends only mode `0`, so it does not claim a complete archive or guarantee the newest measurement. The UI should say “Consultar datos”. Incoming packets are accepted only during a bounded 30-second window (maximum 512 notifications) after a user query.

`onPacket.payload` is a copied, JSON-safe SDK `dicData` map or list. It preserves source dates and units; it is not a clinical interpretation. Unknown SDK data types, raw byte callbacks, oversized frames, deeply nested objects and non-finite numbers are discarded. No measurement values or raw frames are logged.

Synthetic examples of the SDK's field names (not actual measurements):

```json
{
  "battery": {"batteryLevel":"80","Chargingstate":"0","VoltageValue":"..."},
  "heart-rate": [{"date":"2026.11.30 12:20:00","onceHeartValue":"72"}],
  "dynamic-heart-rate": [{"date":"2026.11.30 12:20:00","arrayDynamicHR":"72 73 74"}],
  "steps": [{"date":"2026.11.30","step":"1234","exerciseMinutes":"...","calories":"...","distance":"...","goal":"..."}],
  "sleep": [{"date":"2026-11-30 02:28:01","sleepUnitLength":"1","arraySleepQuality":"1 2 3"}],
  "oxygen": [{"date":"2026.11.30 12:20:00","Blood_oxygen":"98"}],
  "temperature": [{"date":"2026.11.30 12:20:00","temperature":"36.5"}]
}
```

Vendor `sleep.txt` defines each array element as a 1- or 5-minute interval. Unit `1`: value 1 = deep, 2 = light, 3 = REM, other = awake. Unit `5`: divide the raw value by 5; 0–2 = deep, >2–8 = light, >8–20 = REM, other = awake. A returned segment is not a complete night's total. Sleep dates use hyphens; other historical date strings use dots.

## Audit evidence and verification

The selective, read-only SDK audit is at workspace `tmp/jcvital-audit/android/`: `extraction-manifest.json`, `javap-public.txt`, `javap-bytecode.txt`, `javap-resolve.txt`, `sleep.txt`, and vendor BLE source under `v8_kotlion/app/src/main/java/com/jstyle/testv8/ble/`. The audit excludes caches, firmware/DFU and signing material. `about_ble.doc` was not executed or opened with macros.

JAR provenance/hash is recorded in `libs/NOTICE.md`. Only this JAR is a vendor runtime dependency; its API is Java bytecode and has no ABI-specific binaries.

Check the native module through the app's generated development build, then test on a physical Android phone and bracelet: denied/revoked permission; radio off; scan timeout; failed service/CCCD discovery; disconnect during query; foreground/background transition; stale callbacks; empty history; successful six-type reads. Android emulators and Expo Go cannot establish this native hardware integration. Successful native compilation does not verify the bracelet's firmware, actual history format, completeness, or measurement accuracy.
