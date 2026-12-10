const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require('pngjs');
const { toQR } = require('toqr');

const project = path.resolve(__dirname, '..');
const base = path.resolve(process.argv[2] || '');
if (!base.startsWith(path.join(project, '.local') + path.sep)) throw new Error('Unexpected release directory.');
const read = name => JSON.parse(fs.readFileSync(path.join(base, name), 'utf8').replace(/^\uFEFF/, ''));
const build = read('build-status.json');
const standard = read('ipa-audit.json');
const feature = read('ipa-feature-audit.json');
const artifact = read('artifact.json');
const source = read('source-equality-audit.json');
if (build.status !== 'FINISHED' || build.platform !== 'IOS' || build.buildProfile !== 'standalone') throw new Error('Release is not finished.');
if (!standard.passed || !feature.passed || !source.ready || !source.currentMatches) throw new Error('Release audit incomplete.');
if (artifact.buildId !== build.id || artifact.sha256 !== standard.sha256 || standard.build !== build.appBuildVersion) throw new Error('Release artifact mismatch.');
const url = `https://expo.dev/accounts/guillermogherzigs-team/projects/klini/builds/${build.id}`;
const matrix = toQR(url);
const cells = Math.sqrt(matrix.length);
if (!Number.isInteger(cells)) throw new Error('Invalid QR matrix.');
const scale = 8, margin = 4, size = (cells + margin * 2) * scale;
const png = new PNG({ width: size, height: size });
for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
  const col = Math.floor(x / scale) - margin, row = Math.floor(y / scale) - margin;
  const dark = row >= 0 && row < cells && col >= 0 && col < cells && matrix[row * cells + col] === 1;
  const index = (y * size + x) * 4;
  png.data[index] = dark ? 8 : 255;
  png.data[index + 1] = dark ? 36 : 255;
  png.data[index + 2] = dark ? 65 : 255;
  png.data[index + 3] = 255;
}
const directory = path.join(project, 'artifacts', `iphone-installable${build.appBuildVersion}-20261205`);
fs.mkdirSync(directory, { recursive: true });
fs.writeFileSync(path.join(directory, 'klini-iphone-install.png'), PNG.sync.write(png), { flag: 'wx' });
const metadata = { buildNumber: build.appBuildVersion, buildId: build.id, url, status: build.status, platform: 'iPhone', app: 'Klini', qr: 'klini-iphone-install.png', completedAt: build.completedAt, ipaBytes: artifact.bytes, ipaSHA256: artifact.sha256, nativeBuild: true, requiresExpoGo: false, requiresLocalNetwork: false, physicalIPhoneVerified: false };
fs.writeFileSync(path.join(directory, 'installation.json'), JSON.stringify(metadata, null, 2), { flag: 'wx' });
fs.writeFileSync(path.join(directory, 'LEEME.txt'), `Klini ${build.appBuildVersion} para iPhone\n\n${url}\n\nAbre el enlace en Safari del iPhone ya registrado y pulsa Install/Instalar para actualizar Klini. No borres la aplicación anterior para conservar sus registros locales. No requiere Expo Go ni la misma red. Las calles del mapa requieren internet.\n\nIncluye tarjeta de seguro Klini con aseguradora, logotipos hospitalarios y Red médica con Médicos/Hospitales, búsquedas y filtros independientes, lista/mapa y fichas. Probado en simulador Android y web; pendiente instalación física en iPhone.\n`, { flag: 'wx' });
console.log(JSON.stringify({ directory, url, size }));
