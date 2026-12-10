import json
import pathlib
import re
import subprocess
import zipfile

root = pathlib.Path(__file__).parent.parent.parent
output = pathlib.Path(__file__).parent
jar = root / '.local/transtek-sdk-20261201/sdk/android/libs/lifesense-device-plugin-v2.4.4-build38.jar'
classes = []
with zipfile.ZipFile(jar) as source:
    for name in source.namelist():
        if name.endswith('.class') and b'java/io/PrintStream' in source.read(name):
            classes.append(name[:-6].replace('/', '.'))
result = []
for name in classes:
    response = subprocess.run([r'C:/Program Files/Java/jdk-21.0.12.1/bin/javap.exe', '-classpath', str(jar), '-c', '-p', name], capture_output=True, encoding='utf-8', errors='replace')
    text = response.stdout
    output.joinpath('direct-print-' + name + '.txt').write_text(text, encoding='utf-8')
    method = ''
    calls = []
    for line in text.splitlines():
        if re.match(r'^  (public|private|protected|static)', line):
            method = line.strip()
        if 'java/io/PrintStream.' in line:
            calls.append({'method':method, 'call':line.strip()})
    result.append({'class':name, 'calls':calls})
output.joinpath('direct-print-methods.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
print(json.dumps(result, indent=2))

