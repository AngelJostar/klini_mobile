import datetime
import hashlib
import json
import pathlib
import plistlib
import re
import struct

root = pathlib.Path('modules/klini-transtek')
framework = root / 'ios/vendor/LSBluetoothPlugin.xcframework'
source = pathlib.Path('.local/transtek-sdk-20261201/sdk/ios/LSBluetoothPlugin.xcframework')
files = [p for p in framework.rglob('*') if p.is_file()]
copy_matches = all((source / p.relative_to(framework)).is_file() and (source / p.relative_to(framework)).read_bytes() == p.read_bytes() for p in files)
info = plistlib.loads((framework / 'ios-arm64/LSBluetoothPlugin.framework/Info.plist').read_bytes())
bridge = (root / 'ios/KTSTranstekBridge.m').read_text('utf-8-sig')
swift = (root / 'ios/KliniTranstekModule.swift').read_text('utf-8-sig')
binary = (framework / 'ios-arm64/LSBluetoothPlugin.framework/LSBluetoothPlugin').read_bytes()
segments = []
cursor = 32
for _ in range(struct.unpack_from('<I', binary, 16)[0]):
    command, size = struct.unpack_from('<II', binary, cursor)
    if command == 0x19:
        address, virtual_size, file_offset, file_size = struct.unpack_from('<4Q', binary, cursor + 24)
        segments.append((address, file_offset, file_size))
    cursor += size
def file_offset(address):
    for start, offset, size in segments:
        if start <= address < start + size:
            return offset + address - start
    raise ValueError('Address is outside the vendor image.')
selector_pointer = struct.unpack_from('<Q', binary, file_offset(0x170e40))[0] & ((1 << 36) - 1)
selector_offset = file_offset(selector_pointer)
super_selector = binary[selector_offset:binary.index(b'\0', selector_offset)].decode('utf-8')
report = {
    'checkedAt': datetime.datetime.now(datetime.timezone.utc).isoformat(),
    'scope': 'Static source, header and binary inspection only. No Swift/Objective-C compilation, SDK runtime or physical BLE execution.',
    'vendor': {
        'frameworkVersion': info.get('CFBundleShortVersionString'),
        'frameworkBuild': info.get('CFBundleVersion'),
        'executableReleaseMarkers': sorted(set(x.decode() for x in re.findall(rb'2[.]3[.]5(?:[-_.]build[0-9]+)?', binary))),
        'copiedFiles': len(files),
        'allCopiedBytesMatch': copy_matches,
        'phoneExecutableSHA256': hashlib.sha256((framework / 'ios-arm64/LSBluetoothPlugin.framework/LSBluetoothPlugin').read_bytes()).hexdigest(),
    },
    'staticChecks': {
        'publicBridgeMethods': all(f'AsyncFunction("{s}")' in swift for s in ['getAvailability', 'requestPermissions', 'startScan', 'stopScan', 'pair', 'respondToPairing', 'resume', 'disconnect', 'forget', 'getConnectionState']),
        'vendorOperationGateDisabled': 'static const BOOL KTSVendorOperationsEnabled = NO;' in bridge,
        'commonUpdateReason': 'La conexión Transtek requiere una versión corregida del SDK del fabricante.' in bridge,
        'commonUpdateErrorCode': bridge.count('KTSError(@"SDK_REQUIRES_UPDATE", KTSUnavailableMessage)') == 4,
        'vendorOperationsBeforeDefaultManagerAreGated': bridge.index('if (!KTSVendorOperationsEnabled || self.disposed') < bridge.index('[LSBluetoothManager defaultManager]'),
        'scaleTypesOnly': 'LSDeviceTypeWeightScale' in bridge and 'LSDeviceTypeFatScale' in bridge,
        'keychainDeviceOnly': 'kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly' in bridge,
        'JSONAllowlistedCredentials': 'KTSStoredStringKeys' in bridge and 'NSKeyedUnarchiver' not in bridge,
        'sdkFileLoggingExplicitlyDisabled': 'saveDebugMessage:NO' in bridge,
        'noAppConsoleCalls': not re.search(r'\b(?:NSLog|printf|print)\s*\(', bridge),
        'userSlotFilter': 'weight.userNumber != self.pairedUser' in bridge,
        'allUsersSyncDisabled': 'syncAllData = YES' not in bridge and 'syncAllData = NO' in bridge,
        'protocolReadyOnly': 'if (state == LSConnectStateSuccess)' in bridge,
        'stableOnlyBackgroundQueue': 'else if (!weight.isRealtimeData)' in bridge,
        'boundedQueue64': 'self.pendingWeights.count > 64' in bridge,
        'explicitResumeDrainOnly': bridge.count('[self flushPendingWeights]') == 2,
        'nonceReplyGuard': '[response[@"requestId"] isEqual:self.requestId]' in bridge,
        'noMeasurementOrFirmwareRequests': not re.search(r'\[(?:self\.manager|manager)\s+(?:pushSyncSetting|queryDeviceData|pushFileSetting|createTestData|clearPeripheralCache)', bridge),
    },
    'vendorConsoleFinding': {
        'normalWeightRecordsMayBeLogged': True,
        'normalPairCredentialsMayBeLogged': True,
        'proof': 'StandardSyncWorker.logDataObj -> IBGattClients.printlogEvent -> decoded selector printNormalEvent:forDevice: -> IBLogger.logMsg level1. Only level2 checks debugPermission; level1 reaches NSLog.',
        'credentialProof': 'StandardPairWorker.callbackPairResults at0xcaa74 calls LSDeviceInfo.toString at0xcaac8 then printlogEvent at0xcab18. toString reads password at0xbe110 and appends it at0xbe130. The logger path above is unconditionally level1, including with public file logging disabled. NSLog stub0xe24e0 is verified by the Mach-O indirect symbol table.',
        'decodedSuperSelector': super_selector,
        'normalSelectorVerified': super_selector == 'printNormalEvent:forDevice:',
        'NSLogImportVerified': '_NSLog' in pathlib.Path('test-results/transtek-ios-native/vendor-nslog-binding.txt').read_text('utf-8-sig'),
        'publicConsoleOffApiFound': False,
        'privateHooksOrPatchesUsed': False,
        'fileLoggingDisabled': True,
    },
    'sourceHashes': {str(p): hashlib.sha256(p.read_bytes()).hexdigest() for p in [root/'ios/KTSTranstekBridge.h',root/'ios/KTSTranstekBridge.m',root/'ios/KliniTranstekModule.swift',root/'KliniTranstek.podspec',root/'expo-module.config.json',root/'package.json']},
    'validation': {'typescript': 'PASS (npm run typecheck)', 'lint': 'Known unchanged baseline: 5 errors / 3 warnings outside this native module.', 'moduleJSON': 'PASS', 'diffCheck': 'PASS', 'nativeCompilerAvailable': False},
    'pending': [
        'Real Xcode compilation via EAS.',
        'Hardware model compatibility and pairing/weight test.',
        'Physical integration on both iOS and Android is gated until updated vendor SDKs fix credential/clinical console logging. No bypass, private suppression or binary patch is present.',
    ],
}
pathlib.Path('test-results/transtek-ios-native/result.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
print(json.dumps({'vendor': report['vendor'], 'staticChecks': report['staticChecks'], 'vendorConsoleFinding': report['vendorConsoleFinding']}))
