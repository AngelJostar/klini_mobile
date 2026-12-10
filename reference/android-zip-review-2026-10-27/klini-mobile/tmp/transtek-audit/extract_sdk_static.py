import hashlib
import json
import pathlib
import plistlib
import stat
import zipfile

evidence = pathlib.Path(__file__).parent
base = evidence.parent.parent / '.local' / 'transtek-sdk-20261201'
target = base.resolve()
sdk = 'transtektest-master/'
prefixes = [sdk + 'ios/Runner/LSBluetoothPlugin.xcframework/', sdk + 'android/app/libs/', sdk + 'ios/Runner/native/', sdk + 'android/app/src/main/', sdk + 'lib/']
exact = {sdk+'README.md', sdk+'android/app/build.gradle', sdk+'android/build.gradle', sdk+'ios/Podfile'}
selected = []
with zipfile.ZipFile(base / 'transtektest-master.zip') as archive:
    for info in archive.infolist():
        relative = pathlib.PurePosixPath(info.filename)
        if relative.is_absolute() or '..' in relative.parts or '\\' in info.filename or any(':' in part for part in relative.parts):
            raise RuntimeError('Unsafe archive path')
        if stat.S_ISLNK(info.external_attr >> 16):
            raise RuntimeError('Archive symlink rejected')
        if info.is_dir() or info.filename.startswith('__MACOSX/'):
            continue
        if not (any(info.filename.startswith(prefix) for prefix in prefixes) or info.filename in exact or 'license' in info.filename.lower()):
            continue
        if info.file_size > 50 * 1024 * 1024:
            raise RuntimeError('Unexpected SDK member size')
        selected.append(info)
    if sum(info.file_size for info in selected) > 300 * 1024 * 1024:
        raise RuntimeError('Unexpected SDK extraction size')
    manifest = []
    for info in selected:
        if info.filename.startswith(sdk + 'ios/Runner/LSBluetoothPlugin.xcframework/'):
            mapped = 'sdk/ios/LSBluetoothPlugin.xcframework/' + info.filename.split('LSBluetoothPlugin.xcframework/', 1)[1]
        elif info.filename.startswith(sdk + 'android/app/libs/'):
            mapped = 'sdk/android/libs/' + info.filename.split('android/app/libs/', 1)[1]
        else:
            mapped = 'demo/' + info.filename.removeprefix(sdk)
        output = target.joinpath(*pathlib.PurePosixPath(mapped).parts).resolve()
        if not output.is_relative_to(target):
            raise RuntimeError('Extraction escaped its root')
        content = archive.read(info)
        if len(content) != info.file_size:
            raise RuntimeError('ZIP size mismatch')
        digest = hashlib.sha256(content).hexdigest()
        if output.exists():
            if hashlib.sha256(output.read_bytes()).hexdigest() != digest:
                raise RuntimeError('Existing extracted file differs')
        else:
            output.parent.mkdir(parents=True, exist_ok=True)
            output.write_bytes(content)
        manifest.append({'path': info.filename, 'localPath': mapped, 'bytes': len(content), 'sha256': digest})
result = {'root':str(target), 'files':len(manifest), 'bytes':sum(item['bytes'] for item in manifest), 'manifest':manifest}
evidence.joinpath('extraction-manifest.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
print(json.dumps({key:value for key,value in result.items() if key != 'manifest'}))
for entry in manifest:
    if entry['path'].endswith('.jar') or entry['path'].endswith('LSBluetoothPlugin') or entry['path'].endswith('Info.plist'):
        detail = {**entry}
        if entry['path'].endswith('Info.plist'):
            info = plistlib.loads(target.joinpath(entry['localPath']).read_bytes())
            detail['plist'] = {key:value for key,value in info.items() if key in ['CFBundleShortVersionString','CFBundleVersion','MinimumOSVersion','AvailableLibraries','CFBundleIdentifier']}
        print(json.dumps(detail))
