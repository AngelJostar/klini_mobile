import hashlib
import json
import pathlib
import shutil
import zipfile

evidence = pathlib.Path(__file__).parent
base = evidence.parent.parent / '.local' / 'transtek-sdk-20261201'
inner = base / 'transtektest-master.zip'
with zipfile.ZipFile(base / 'Transtek.zip') as outer:
    info = outer.getinfo('transtektest-master.zip')
    if info.file_size > 100 * 1024 * 1024:
        raise RuntimeError('Unexpected project archive size')
    if not inner.exists():
        with outer.open(info) as source, inner.open('xb') as output:
            shutil.copyfileobj(source, output)
with zipfile.ZipFile(inner) as project:
    entries = [{'path': item.filename, 'bytes': item.file_size, 'compressedBytes': item.compress_size} for item in project.infolist()]
    wanted = [item for item in entries if any(value in item['path'].lower() for value in ['xcframework', '.jar', '.aar', 'license', 'readme', '.gradle', 'lsbluetooth', 'lsscale', 'bind', 'device_info'])]
result = {'archive': str(inner.resolve()), 'bytes': inner.stat().st_size, 'sha256': hashlib.sha256(inner.read_bytes()).hexdigest(), 'files': len(entries), 'entries': entries}
evidence.joinpath('project-inventory.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
print(json.dumps({key: value for key, value in result.items() if key != 'entries'}))
print(json.dumps(wanted[:180], indent=2))
