import json
import pathlib
import re
from urllib.parse import urlsplit
from pypdf import PdfReader

source = pathlib.Path(r'C:/Users/Guillermo/Downloads/Transtek Bluetooth Device SDK Development Guide.pdf')
output = pathlib.Path(__file__).parent
reader = PdfReader(source)
pages = []
urls = []
for number, page in enumerate(reader.pages, 1):
    text = page.extract_text(extraction_mode='layout')
    pages.append({'page': number, 'text': text})
    for annotation in page.get('/Annots', []):
        link = annotation.get_object().get('/A', {}).get('/URI')
        if link:
            urls.append({'page': number, 'url': str(link)})
output.joinpath('pages.json').write_text(json.dumps(pages, ensure_ascii=False, indent=2), encoding='utf-8')
output.joinpath('manual-layout.txt').write_text('\n\n'.join(f'=== PAGE {page["page"]} ===\n{page["text"]}' for page in pages), encoding='utf-8')
output.joinpath('urls.json').write_text(json.dumps(urls, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps({'pages':len(pages), 'links':[{'page': item['page'], 'host':urlsplit(item['url']).netloc, 'path':urlsplit(item['url']).path} for item in urls]}, ensure_ascii=False))
for page in pages[:5]:
    print(f'=== PAGE {page["page"]} ===')
    for line in page['text'].splitlines():
        if re.search(r'app.?key|app.?secret|password|license.?key', line, re.I):
            print('[credential-related documentation line omitted]')
        else:
            print(line)
