# JC Vital V8 — supplied iOS SDK audit

Inspected 2026-11-30. This is a read-only source/binary audit; no SDK code, firmware, peripheral, permission request, signing or build was executed.

## Provenance and package

- User archive: `JCVital V8 Smart Bracelet_Native iOS SDK_20260604.zip`; selective extracted-file hashes are in `manifest.json`.
- Relevant SDK: `V8 IOS/BleSDK/{BleSDK_V8.h,BleSDK_Header_V8.h,DeviceData_V8.h,libBleSDK.a}`. The same SDK files are duplicated in the vendor demo.
- Static library: 179,888 bytes; SHA256 `2a2bd122025c4d81f15bd292948947aba526d3fe3d7c4f973748577f4070b2a6`.
- Thin ar archive contains `BleSDK_V8.o` and `DeviceData_V8.o`, both arm64 (`CPU_TYPE_ARM64`, subtype0), iOS device minimum11.0, built with SDK26.2. There is no iOS Simulator slice; see `staticlib-architecture.json`.
- No explicit LICENSE/COPYING/NOTICE file was found outside vendor `.git` metadata. Headers show original author/date; demo code includes an all-rights-reserved copyright. Retain provenance; do not publish SDK files independently.
- Excluded vendor build caches, `.git`, `__MACOSX`, lockfiles, signing material, and firmware from any proposed production import. A few demo XIB/DS_Store files extracted for local staging have no integration role and are not proposed for production.

## Transport

Confirmed in `PrefixHeader.pch`: service `FFF0`, write characteristic `FFF6`, notify characteristic `FFF7` (Bluetooth base UUID expansion for all three).

The demo `NewBle.m` uses CoreBluetooth, scans with caller-supplied service filters, discovers services/characteristics, enables notifications and writes with response. It is sample code rather than a suitable application transport: it globally reconnects on errors, logs raw payloads to files, announces communication before notification acknowledgement and has no reliable write/query queue or connection deadline. Implement an isolated CoreBluetooth adapter, wait for `didUpdateNotificationState` success before claiming ready, serialize response writes and reads, bound scan/connect/read durations, and close on background/scope changes. No system pairing or peripheral settings change is required for the supplied basic GATT transport.

## Codec and read-only commands

`[BleSDK_V8 sharedManager]` is the vendor singleton. Commands produce `NSMutableData`; notification decoding uses `DataParsingWithData:` and yields `DeviceData_V8` with `dataType`, `dicData`, `dataEnd`.

| Read | Command | Type | Payload |
| --- | --- | ---: | --- |
| Battery | `GetDeviceBatteryLevel` |9| `batteryLevel` percent |
| Name/version | `GetDeviceName` / `GetDeviceVersion` |15/11| `deviceName` / `deviceVersion` |
| Steps by day | `GetTotalActivityDataWithMode:withStartDate:` |25| `arrayTotalActivityData` entries: date, step, calories, distance, exerciseMinutes, activeMinutes |
| Single/automatic HR | `GetSingleHRDataWithMode:withStartDate:` |29| `arraySingleHR`: date, singleHR |
| Continuous HR | `GetContinuousHRDataWithMode:withStartDate:` |28| `arrayContinuousHR`: date, arrayHR; vendor documents five-second sample intervals |
| Sleep | `GetDetailSleepDataWithMode:withStartDate:` |27| `arrayDetailSleepData`: startTime_SleepData, totalSleepTime, arraySleepQuality, sleepUnitLength |
| SpO2 automatic | `GetAutomaticSpo2DataWithMode:withStartDate:` |45| `arrayAutomaticSpo2Data`: date, automaticSpo2Data |
| SpO2 manual history | `GetManualSpo2DataWithMode:withStartDate:` |46| `arrayManualSpo2Data`: date, manualSpo2Data |
| Temperature | `GetTemperatureDataWithMode:withStartDate:` |48| **actual binary/demo key** `arrayemperatureData`; documentation also names `arrayTemperatureData`; date, temperature |

Use fixed mode0 for the first/latest batch and nil date, following the vendor demo. Mode2 requests continuation, at most50 records per documented batch. Do not expose arbitrary mode parameters: `0x99` deletes history. Bound pagination and record counts; a read failure should not silently substitute old examples.

Sleep labels are specific to this SDK:1deep,2light,3REM,0awake. Preserve `sleepUnitLength`/total duration rather than treating every item as one minute. Device timestamps use local strings such as `2026.05.07 10:00:00`; do not reinterpret these as UTC or silently replace them with current phone time. Total steps is a dated daily record and may not be today.

`RealTimeDataWithType:1` enables a stream carrying step, calories, distance, time, StrengthTrainingTime, heartRate, temperature, spo2 (type24);0disables it. This changes transient upload mode and is not needed for an initial history-only read. `manualMeasurementWithDataType:measurementTime:open:` starts/stops HR or SpO2 acquisition (minimum30s). Its command acknowledgement type80is **not** the measured result: values arrive through type24. Leave this outside automatic connection setup.

## Important limitations

- The header includes many capabilities for the vendor SDK family. It explicitly says HRV measurement is not supported on this device; ECG, BP/calibration, glucose and other generic declarations do not establish V8 model capability. Initial metrics should be limited to fields actually returned and validated.
- Temperature documentation mixes raw units0.1°C with an already-decoded example36.5°C, and the sample has a misspelled array key confirmed by binary strings. Do not divide every decoded temperature by10without evidence; validate the actual vendor output during hardware testing.
- ServiceFFF0 alone is not authenticated model identity. Match the discovered service/characteristics and require explicit user device selection; do not claim that everyFFF0peripheral is JC Vital V8.
- Vendor static parser state is global. Use only one selected peripheral and one query pipeline; keep application observations in memory and clear them when disconnecting/changing profile/backgrounding. Do not log payloads or silently write medical records.
- iOS native compilation requires macOS/Xcode or an authorized Expo cloud build. Windows static inspection cannot establish Swift/Objective-C link success or real BLE behavior.

## Expo module approach

Use a local Expo native module rather than editing generated `ios/`. A small Objective-C codec wrapper can import vendor headers privately and expose Foundation `NSData`/`NSDictionary` functions to Swift, avoiding NS_ENUM/struct import-name assumptions. The Swift transport owns CoreBluetooth state and serial operations. The pod must link the supplied static library only for iPhone device builds; Simulator needs a conditional unsupported stub or a vendor XCFramework with proper simulator slices, not global exclusion of arm64. Add only the iOS Bluetooth usage description via an app config plugin. Do not add Bluetooth background modes for a foreground-only first integration.
