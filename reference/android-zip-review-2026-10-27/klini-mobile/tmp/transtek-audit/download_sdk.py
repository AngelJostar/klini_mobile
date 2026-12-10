import hashlib
import json
import pathlib
import urllib.parse
import urllib.request
import zipfile

evidence = pathlib.Path(__file__).parent
destination = evidence.parent.parent / '.local' / 'transtek-sdk-20261201'
destination.mkdir(parents=True, exist_ok=True)
archive = destination / 'Transtek.zip'
source = json.loads(evidence.joinpath('urls.json').read_text(encoding='utf-8'))[0]['url']
parts = urllib.parse.urlsplit(source)
query = urllib.parse.parse_qs(parts.query)
query['dl'] = ['1']
url = urllib.parse.urlunsplit((parts.scheme, parts.netloc, parts.path, urllib.parse.urlencode(query, doseq=True), ''))
if not archive.exists():
    request = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    downloaded = 0
    digest = hashlib.sha256()
    with urllib.request.urlopen(request, timeout=45) as response, archive.open('xb') as output:
        if 'zip' not in response.headers.get('Content-Type', ''):
            raise RuntimeError('Expected SDK ZIP')
        while block := response.read(1024 * 1024):
            downloaded += len(block)
            if downloaded > 400 * 1024 * 1024:
                raise RuntimeError('Unexpected archive size')
            digest.update(block)
            output.write(block)
    if downloaded != 291856630:
        raise RuntimeError('Archive length changed; review before use')
else:
    downloaded = archive.stat().st_size
    digest = hashlib.sha256(archive.read_bytes())
with zipfile.ZipFile(archive) as zipped:
    listing = [{'path': item.filename, 'bytes': item.file_size, 'compressedBytes': item.compress_size} for item in zipped.infolist()]
result = {'archive': str(archive.resolve()), 'bytes': downloaded, 'sha256': digest.hexdigest(), 'files': len(listing), 'entries': listing}
evidence.joinpath('archive-inventory.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
print(json.dumps({key: value for key, value in result.items() if key != 'entries'}))
print(json.dumps(listing[:60], indent=2))
