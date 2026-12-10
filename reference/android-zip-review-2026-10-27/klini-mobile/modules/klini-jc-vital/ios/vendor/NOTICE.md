# Supplied JC Vital V8 iOS SDK

These four vendor files were supplied by the user in
`JCVital V8 Smart Bracelet_Native iOS SDK_20260604.zip`:

| File | SHA256 |
| --- | --- |
| BleSDK_V8.h | 8a51c60cece7169a90caa6e111c13f62d46b218270019e34d49548efa37da7ee |
| BleSDK_Header_V8.h | 8de44a6f0b4f15d4279c177b8db3ffdc18e41f66a2373c478f43fc5fcff58ac7 |
| DeviceData_V8.h | 346f2f9b6880105d63992e373870f200483bc574f0da5160210987a886f38746 |
| libBleSDK.a | 2a2bd122025c4d81f15bd292948947aba526d3fe3d7c4f973748577f4070b2a6 |

Archive SHA256: `7251b69e9c38ba9c1f4737aa7d7b0c9766fa9f202ef5fc95cd23c8c5e3a97fee`.

Vendor headers identify the original author as yang sai, created 2022-04-27.
The archive does not provide an explicit redistribution license. This notice
records provenance for the private Klini integration and grants no additional
rights to the vendor SDK. Vendor examples, firmware, OTA, loggers and signing
material are not included here.

The static library contains iOS-device arm64 objects only (minimum iOS11.0,
SDK26.2). It is linked only for iPhone device builds. Simulator builds use an
unsupported codec stub; do not add a global arm64 architecture exclusion.
