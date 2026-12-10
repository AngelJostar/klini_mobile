import json
import pathlib
import urllib.parse
import urllib.request
import urllib.error

directory = pathlib.Path(__file__).parent
link = json.loads(directory.joinpath('urls.json').read_text(encoding='utf-8'))[0]['url']
parts = urllib.parse.urlsplit(link)
query = urllib.parse.parse_qs(parts.query)
query['dl'] = ['1']
url = urllib.parse.urlunsplit((parts.scheme, parts.netloc, parts.path, urllib.parse.urlencode(query, doseq=True), ''))
try:
    request = urllib.request.Request(url, method='HEAD', headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(request, timeout=30) as response:
        destination = urllib.parse.urlsplit(response.url)
        report = {'status': response.status, 'contentType': response.headers.get('Content-Type'), 'contentLength': response.headers.get('Content-Length'), 'disposition': response.headers.get('Content-Disposition'), 'finalHost': destination.netloc, 'finalPath': destination.path}
except urllib.error.HTTPError as error:
    report = {'status': error.code, 'reason': error.reason}
except Exception as error:
    report = {'errorType': type(error).__name__, 'reason': str(error.reason) if isinstance(error, urllib.error.URLError) else 'Download probe failed'}
directory.joinpath('download-probe.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
print(json.dumps(report))
