"""Static IPA inspection only. Never executes the app, vendor SDK or firmware.

Only reads the IPA, optional prior IPA, and (optionally) invokes installed
OpenSSL for the embedded profile's CMS signature. No credential files/env.
Sensitive profile/device/team/certificate values stay in memory; output is
limited to booleans, counts, bundle metadata, artifact hash and symbol counts.
"""
import argparse
import datetime as dt
import hashlib
import json
import pathlib
import plistlib
import re
import shutil
import struct
import subprocess
import zipfile


def cstring(data, start, end):
    if not 0 <= start <= end <= len(data):
        raise ValueError('String bounds outside Mach-O')
    stop = data.find(b'\0', start, end)
    return data[start:stop if stop >= 0 else end].decode('utf-8', 'replace')


def uleb(data, pos):
    value, shift = 0, 0
    while pos < len(data):
        byte = data[pos]
        pos += 1
        value |= (byte & 127) << shift
        if not byte & 128:
            return value, pos
        shift += 7
        if shift > 63:
            raise ValueError('Invalid export ULEB')
    raise ValueError('Truncated export ULEB')


def export_names(data):
    result = set()

    def visit(pos, prefix, stack):
        if pos in stack or len(stack) > 512:
            raise ValueError('Invalid export trie')
        terminal_size, cursor = uleb(data, pos)
        terminal_end = cursor + terminal_size
        if terminal_end > len(data):
            raise ValueError('Export terminal outside Mach-O')
        if terminal_size:
            result.add(prefix)
        if terminal_end == len(data):
            return
        cursor = terminal_end + 1
        for _ in range(data[terminal_end]):
            label = cstring(data, cursor, len(data))
            cursor += len(label.encode('utf-8')) + 1
            child, cursor = uleb(data, cursor)
            visit(child, prefix + label, stack | {pos})

    if data:
        visit(0, '', set())
    return result


def macho(data):
    if data[:4] in (b'\xca\xfe\xba\xbe', b'\xca\xfe\xba\xbf'):
        fat64 = data[3] == 191
        for index in range(struct.unpack_from('>I', data, 4)[0]):
            pos = 8 + index * (32 if fat64 else 20)
            if struct.unpack_from('>I', data, pos)[0] == 0x100000C:
                off, size = struct.unpack_from('>QQ' if fat64 else '>II', data, pos + 8)
                data = data[off:off + size]
                break
    if data[:4] != b'\xcf\xfa\xed\xfe':
        return None
    dependencies, rpaths, imports, defined = [], [], [], set()
    export_range = symtab = signature_range = None
    pos = 32
    ncmds = struct.unpack_from('<I', data, 16)[0]
    for _ in range(ncmds):
        command, size = struct.unpack_from('<II', data, pos)
        if size < 8 or pos + size > len(data):
            raise ValueError('Invalid Mach-O command bounds')
        if command in (0xC, 0x80000018, 0x8000001F, 0x80000023):
            off = struct.unpack_from('<I', data, pos + 8)[0]
            dependencies.append({'name': cstring(data, pos + off, pos + size), 'weak': command == 0x80000018})
        elif command == 0x8000001C:
            off = struct.unpack_from('<I', data, pos + 8)[0]
            rpaths.append(cstring(data, pos + off, pos + size))
        elif command == 0x80000033:
            export_range = struct.unpack_from('<II', data, pos + 8)
        elif command in (0x22, 0x80000022) and export_range is None:
            export_range = struct.unpack_from('<10I', data, pos + 8)[8:10]
        elif command == 2:
            symtab = struct.unpack_from('<4I', data, pos + 8)
        elif command == 0x1D:
            signature_range = struct.unpack_from('<II', data, pos + 8)
        pos += size
    if symtab:
        symoff, count, stroff, strsize = symtab
        if symoff + count * 16 > len(data) or stroff + strsize > len(data):
            raise ValueError('Symbol table outside Mach-O')
        for index in range(count):
            idx, kind, section, desc = struct.unpack_from('<IBBH', data, symoff + index * 16)
            if idx >= strsize or kind & 0xE0:
                continue
            name = cstring(data, stroff + idx, stroff + strsize)
            if kind & 0xE == 0 and kind & 1 and not desc & 0x40:
                imports.append({'name': name, 'ordinal': desc >> 8})
            elif kind & 0xE != 0:
                defined.add(name)
    exports = set()
    if export_range and export_range[1]:
        start, size = export_range
        if start + size > len(data):
            raise ValueError('Export trie outside Mach-O')
        exports = export_names(data[start:start + size])
    entitlements, der_present = {}, False
    if signature_range:
        start, size = signature_range
        blob = data[start:start + size]
        magic, length, count = struct.unpack_from('>III', blob, 0)
        if magic != 0xFADE0CC0 or length > len(blob):
            raise ValueError('Invalid signature superblob')
        for index in range(count):
            kind, off = struct.unpack_from('>II', blob, 12 + index * 8)
            _, size = struct.unpack_from('>II', blob, off)
            if off + size > len(blob):
                raise ValueError('Invalid signature blob bounds')
            if kind == 5:
                entitlements = plistlib.loads(blob[off + 8:off + size])
            elif kind == 7:
                der_present = True
    return {'cpuArm64': struct.unpack_from('<I', data, 4)[0] == 0x100000C,
            'dependencies': dependencies, 'rpaths': rpaths, 'imports': imports,
            'defined': defined | exports, 'exports': exports, 'entitlements': entitlements,
            'derEntitlements': der_present, 'data': data}


def profile_data(raw):
    start = raw.find(b'<?xml')
    end = raw.find(b'</plist>', start)
    if start < 0 or end < 0:
        raise ValueError('Embedded provisioning profile plist missing')
    return plistlib.loads(raw[start:end + 8])


def runtime_metadata(data):
    """Decode definitions from runtime registration sections, not string matches.

    This arm64 build uses DYLD_CHAINED_PTR_64_OFFSET (6), per Apple's
    mach-o/fixup-chains.h. Refuse unsupported formats rather than guessing.
    """
    segments, sections, fixups_header = [], {}, None
    pos = 32
    for _ in range(struct.unpack_from('<I', data, 16)[0]):
        command, size = struct.unpack_from('<II', data, pos)
        if command == 0x19:
            name = cstring(data, pos + 8, pos + 24)
            vm, vmsize, off, filesize = struct.unpack_from('<4Q', data, pos + 24)
            segments.append({'name': name, 'vm': vm, 'vmsize': vmsize, 'off': off, 'size': filesize})
            for index in range(struct.unpack_from('<I', data, pos + 64)[0]):
                at = pos + 72 + index * 80
                section_name = cstring(data, at, at + 16)
                addr, length, fileoff = struct.unpack_from('<QQI', data, at + 32)
                sections[section_name] = {'addr': addr, 'size': length, 'off': fileoff}
        elif command == 0x80000034:
            fixups_header = struct.unpack_from('<II', data, pos + 8)[0]
        pos += size
    base = next(s['vm'] for s in segments if s['name'] == '__TEXT')

    def fileoff(vm):
        for segment in segments:
            if segment['vm'] <= vm < segment['vm'] + segment['size']:
                return segment['off'] + vm - segment['vm']
        raise ValueError('Runtime metadata pointer outside file-backed segments')

    fixups, formats = {}, set()
    if fixups_header is not None:
        starts = fixups_header + struct.unpack_from('<I', data, fixups_header + 4)[0]
        count = struct.unpack_from('<I', data, starts)[0]
        for index in range(count):
            relative = struct.unpack_from('<I', data, starts + 4 + index * 4)[0]
            if not relative:
                continue
            header = starts + relative
            size, page_size, fmt, segment_vmoff, _, page_count = struct.unpack_from('<IHHQIH', data, header)
            formats.add(fmt)
            if fmt != 6:
                raise ValueError('Unsupported chained pointer format for ObjC audit')
            for page in range(page_count):
                start = struct.unpack_from('<H', data, header + 22 + page * 2)[0]
                if start == 0xFFFF:
                    continue
                if start & 0x8000:
                    raise ValueError('Unsupported multi-start chained page')
                address = base + segment_vmoff + page * page_size + start
                visited = set()
                while True:
                    at = fileoff(address)
                    if at in visited:
                        raise ValueError('Cyclic chained pointer')
                    visited.add(at)
                    raw = struct.unpack_from('<Q', data, at)[0]
                    # Bound imports resolve externally and cannot define these classes.
                    if not raw >> 63:
                        target = raw & ((1 << 36) - 1)
                        high8 = (raw >> 36) & 0xFF
                        fixups[at] = base + (target | (high8 << 56))
                    step = ((raw >> 51) & 0xFFF) * 4
                    if not step:
                        break
                    address += step

    def pointer(at):
        if fixups_header is not None:
            if at not in fixups:
                raise ValueError('Expected local rebase in ObjC metadata')
            return fixups[at]
        return struct.unpack_from('<Q', data, at)[0]

    objc_classes = []
    classlist = sections.get('__objc_classlist')
    if classlist:
        for at in range(classlist['off'], classlist['off'] + classlist['size'], 8):
            class_at = fileoff(pointer(at))
            ro_at = fileoff(pointer(class_at + 32) & ~7)
            name_at = fileoff(pointer(ro_at + 24))
            objc_classes.append(cstring(data, name_at, min(len(data), name_at + 1024)))

    def relative_target(at, indirect=False):
        value = struct.unpack_from('<i', data, at)[0]
        if value == 0:
            return None
        target = at + (value & ~1 if indirect else value)
        return fileoff(pointer(target)) if indirect and value & 1 else target

    def descriptor_name(at, seen=None):
        seen = set() if seen is None else seen
        if at in seen or len(seen) > 20:
            raise ValueError('Invalid Swift context descriptor parent')
        flags = struct.unpack_from('<I', data, at)[0]
        kind = flags & 0x1F
        # Module, nominal class/struct/enum names sit after flags and parent.
        if kind not in (0, 16, 17, 18):
            return None
        name_at = relative_target(at + 8)
        if name_at is None:
            return None
        name = cstring(data, name_at, min(len(data), name_at + 1024))
        parent = relative_target(at + 4, indirect=True)
        parent_name = descriptor_name(parent, seen | {at}) if parent is not None else None
        return (parent_name + '.' if parent_name else '') + name

    swift_classes = []
    types = sections.get('__swift5_types')
    if types:
        for at in range(types['off'], types['off'] + types['size'], 4):
            descriptor = relative_target(at)
            if descriptor is None:
                continue
            flags = struct.unpack_from('<I', data, descriptor)[0]
            if flags & 0x1F == 16:
                name = descriptor_name(descriptor)
                if name:
                    swift_classes.append(name)
    return {'chainedPointerFormats': sorted(formats), 'objcClasses': objc_classes,
            'swiftClasses': swift_classes, 'localRebasesDecoded': len(fixups)}


def read_ipa(path):
    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        infos = [n for n in names if re.fullmatch(r'Payload/[^/]+\.app/Info\.plist', n)]
        if len(infos) != 1:
            raise ValueError('Expected one app in IPA')
        root = infos[0].rsplit('/', 1)[0]
        info = plistlib.loads(archive.read(infos[0]))
        native, private_paths = {}, []
        embedded_bundle_bytes = 0
        for name in names:
            if name.endswith('/'):
                continue
            if '/.env' in name or '/.local/' in name or name.endswith(('.dpapi', '.p12', '.p8')):
                private_paths.append(name)
            data = archive.read(name)
            if name.endswith(('.jsbundle', '.hbc')):
                embedded_bundle_bytes += len(data)
            parsed = macho(data) if len(data) > 32 else None
            if parsed:
                native[name] = parsed
        profile_raw = archive.read(root + '/embedded.mobileprovision')
        return {'root': root, 'info': info, 'native': native, 'names': names,
                'main': root + '/' + info['CFBundleExecutable'],
                'profileRaw': profile_raw, 'profile': profile_data(profile_raw),
                'embeddedBundleBytes': embedded_bundle_bytes, 'privatePaths': private_paths}


def audit(ipa_path, baseline_path, expected_build):
    current = read_ipa(ipa_path)
    prior = read_ipa(baseline_path) if baseline_path else None
    info, profile = current['info'], current['profile']
    native = current['native']
    main = native[current['main']]
    ent, profile_ent = main['entitlements'], profile.get('Entitlements', {})
    missing_dependencies, missing_expo_symbols = [], []

    def resolve(name):
        if name.startswith('@rpath/'):
            suffix = name[len('@rpath/'):]
            for candidate in (current['root'] + '/Frameworks/' + suffix, current['root'] + '/' + suffix):
                if candidate in native:
                    return candidate
        return None

    for binary, parsed in native.items():
        for dep in parsed['dependencies']:
            if not dep['weak'] and dep['name'].startswith('@rpath/') and '.framework/' in dep['name'] and resolve(dep['name']) is None:
                missing_dependencies.append({'binary': binary, 'dependency': dep['name']})
        for symbol in parsed['imports']:
            ordinal = symbol['ordinal']
            if 1 <= ordinal <= len(parsed['dependencies']):
                dependency = resolve(parsed['dependencies'][ordinal - 1]['name'])
                if dependency and 'ExpoModulesCore.framework/' in dependency and symbol['name'] not in native[dependency]['exports']:
                    missing_expo_symbols.append({'binary': binary, 'symbol': symbol['name']})
    needles = {'module': 'KliniJCVitalModule', 'codec': 'OBJC_CLASS_$_KJVCodec',
               'vendorSdk': 'OBJC_CLASS_$_BleSDK_V8', 'vendorData': 'OBJC_CLASS_$_DeviceData_V8'}
    definitions = {label: {name: sum(needle in symbol for symbol in parsed['defined'])
                           for name, parsed in native.items()
                           if any(needle in symbol for symbol in parsed['defined'])}
                   for label, needle in needles.items()}
    metadata = runtime_metadata(main['data'])
    # Release builds hide private symbol-table names; class registration metadata
    # is authoritative evidence of a definition when public exports are absent.
    expected_classes = {'module': 'KliniJCVital.KliniJCVitalModule', 'codec': 'KJVCodec',
                        'vendorSdk': 'BleSDK_V8', 'vendorData': 'DeviceData_V8'}
    class_definitions = {
        label: expected in (metadata['swiftClasses'] if label == 'module' else metadata['objcClasses'])
        for label, expected in expected_classes.items()}
    openssl = shutil.which('openssl')
    cms_valid = None
    if openssl:
        verification = subprocess.run([openssl, 'cms', '-verify', '-inform', 'DER', '-noverify'],
                                      input=current['profileRaw'], stdout=subprocess.PIPE,
                                      stderr=subprocess.PIPE, check=False)
        cms_valid = verification.returncode == 0
    now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
    expired = profile['ExpirationDate'] <= now
    baseline_checks = {}
    if prior:
        old = prior['profile']
        baseline_checks = {
            'sameProfileBytes': current['profileRaw'] == prior['profileRaw'],
            'sameRegisteredDevices': sorted(profile.get('ProvisionedDevices', [])) == sorted(old.get('ProvisionedDevices', [])),
            'sameSigningCertificates': sorted(profile.get('DeveloperCertificates', [])) == sorted(old.get('DeveloperCertificates', [])),
            'sameTeam': profile.get('TeamIdentifier') == old.get('TeamIdentifier'),
            'sameAppIdentifier': profile_ent.get('application-identifier') == old.get('Entitlements', {}).get('application-identifier')}
    checks = {
        'expectedBuild': info.get('CFBundleVersion') == str(expected_build),
        'expectedBundle': info.get('CFBundleIdentifier') == 'mx.klini.review',
        'arm64Executable': main['cpuArm64'],
        'bluetoothPurposePresent': bool(info.get('NSBluetoothAlwaysUsageDescription', '').strip()),
        'bluetoothPurposeNamesJcVital': 'JC Vital' in info.get('NSBluetoothAlwaysUsageDescription', ''),
        'embeddedJavaScript': current['embeddedBundleBytes'] > 100000,
        'noDevLauncher': not any('devlauncher' in n.lower() or 'devmenu' in n.lower() for n in current['names']),
        'healthkitEntitlement': ent.get('com.apple.developer.healthkit') is True,
        'productionEntitlement': ent.get('get-task-allow') is False,
        'appIdMatchesProfile': ent.get('application-identifier') == profile_ent.get('application-identifier'),
        'teamMatchesProfile': ent.get('com.apple.developer.team-identifier') == profile_ent.get('com.apple.developer.team-identifier'),
        'profileUnexpired': not expired,
        'registeredDevicesPresent': len(profile.get('ProvisionedDevices', [])) > 0,
        'profileCmsSignature': cms_valid is True,
        'nativeJcModuleDefined': class_definitions['module'],
        'nativeCodecDefined': class_definitions['codec'],
        'vendorSdkDefined': class_definitions['vendorSdk'],
        'vendorDataDefined': class_definitions['vendorData'],
        'strongFrameworkDependenciesPresent': not missing_dependencies,
        'expoCoreStrongImportsResolved': not missing_expo_symbols,
        'noPrivateMaterialPaths': not current['privatePaths'],
        **baseline_checks}
    return {
        'ipa': str(ipa_path.resolve()), 'bytes': ipa_path.stat().st_size,
        'sha256': hashlib.sha256(ipa_path.read_bytes()).hexdigest(),
        'bundleIdentifier': info.get('CFBundleIdentifier'), 'build': info.get('CFBundleVersion'),
        'version': info.get('CFBundleShortVersionString'), 'minimumOSVersion': info.get('MinimumOSVersion'),
        'bluetoothPurpose': info.get('NSBluetoothAlwaysUsageDescription'),
        'embeddedBundleBytes': current['embeddedBundleBytes'], 'machoBinaries': len(native),
        'nativeDefinitionCounts': definitions,
        'runtimeClassDefinitions': class_definitions,
        'runtimeMetadataMethod': {'chainedPointerFormats': metadata['chainedPointerFormats'],
                                  'localRebasesDecoded': metadata['localRebasesDecoded'],
                                  'objcClassListCount': len(metadata['objcClasses']),
                                  'swiftClassDescriptorCount': len(metadata['swiftClasses']),
                                  'expectedClasses': expected_classes},
        'registeredDeviceCount': len(profile.get('ProvisionedDevices', [])),
        'signingCertificateCount': len(profile.get('DeveloperCertificates', [])),
        'profileExpirationUTC': profile['ExpirationDate'].isoformat() + 'Z',
        'mainExecutableRpaths': main['rpaths'], 'derEntitlementsPresent': main['derEntitlements'],
        'missingStrongFrameworks': missing_dependencies, 'missingExpoCoreStrongImports': missing_expo_symbols,
        'privateMaterialPathCount': len(current['privatePaths']),
        'checks': checks, 'passed': all(checks.values()),
        'limits': ['Static inspection only; no app, SDK, firmware or BLE execution.',
                   'CMS profile content signature verified without CA trust-chain validation.',
                   'Executable code signature, certificate trust/revocation and physical iPhone installation are not fully verified.',
                   'Symbol definitions establish inclusion/linkage, not successful runtime registration or a physical bracelet connection.']}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ipa', type=pathlib.Path)
    parser.add_argument('output', type=pathlib.Path)
    parser.add_argument('--baseline', type=pathlib.Path)
    parser.add_argument('--build', default='14')
    args = parser.parse_args()
    result = audit(args.ipa, args.baseline, args.build)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2), encoding='utf-8')
    print(json.dumps({'passed': result['passed'], 'build': result['build'],
                      'bytes': result['bytes'], 'sha256': result['sha256'],
                      'checks': result['checks']}, indent=2))
    raise SystemExit(0 if result['passed'] else 1)
