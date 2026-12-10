/* Local preparation only: no credentials, network, upload or build submission. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const ignore = require('ignore');
const source = path.resolve(__dirname, '..');
const iosBuildNumber = JSON.parse(fs.readFileSync(path.join(source, 'app.json'), 'utf8')).expo.ios.buildNumber;
if (!/^\d+$/.test(iosBuildNumber)) throw new Error('Build iOS inválido.');
const revision = process.argv[2] || '';
if (revision && !/^r[2-9]\d*$/.test(revision)) throw new Error('Revisión de compilación inválida.');
const task = path.join(source, '.local', `iphone-installable${iosBuildNumber}-20261205${revision ? '-' + revision : ''}`);
const destination = path.join(task, 'app');
if (fs.existsSync(destination)) throw new Error('La copia de compilación ya existe; no se sobrescribirá.');
const excluded = ignore().add(fs.readFileSync(path.join(source, '.easignore'), 'utf8'));
const roots = ['App.tsx', 'app.config.js', 'app.json', 'eas.json', 'package.json', 'package-lock.json', 'tsconfig.json', '.easignore', 'babel.config.js', 'metro.config.js', 'assets', 'src', 'plugins', 'modules'];
const manifest = [];
const secret = /\b(?:sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{25,}|(?:sk|rk)_(?:test|live)_[A-Za-z0-9]{16,}|AIza[A-Za-z0-9_-]{30,}|gh[pousr]_[A-Za-z0-9]{25,}|ghs_[A-Za-z0-9]{25,}|AKIA[A-Z0-9]{16}|expo_[A-Za-z0-9]{25,})\b|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/;
function collect(relative) {
  const original = path.join(source, relative);
  if (!fs.existsSync(original)) return;
  const stat = fs.lstatSync(original);
  if (stat.isSymbolicLink()) throw new Error(`Enlace inesperado: ${relative}`);
  if (excluded.ignores(relative.replaceAll('\\', '/'))) return;
  if (stat.isDirectory()) {
    for (const name of fs.readdirSync(original).sort()) collect(path.join(relative, name));
    return;
  }
  if (!stat.isFile()) throw new Error(`Archivo no regular: ${relative}`);
  const normalized = relative.replaceAll('\\', '/');
  if (/(^|\/)(?:\.env(?:\..*)?|\.git|\.local|\.expo|test-results|credentials\.json)(\/|$)|\.(?:p12|p8|pem|key|dpapi|mobileprovision|ipa|zip)$/i.test(normalized)) throw new Error(`Ruta privada excluida: ${normalized}`);
  const bytes = fs.readFileSync(original);
  if (secret.test(bytes.toString('utf8'))) throw new Error(`Revisar posible secreto en ${normalized}; no se imprimió su contenido.`);
  manifest.push({ path: normalized, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') });
}
roots.forEach(collect);
const requiredFiles = ['src/components/InsuranceMemberCard.tsx', 'src/components/InsuranceNetworkPopup.tsx', 'src/services/hospitalMapPhotos.ts', 'src/domain/insuranceNetwork.ts', 'src/components/DirectoryDoctorMap.tsx', 'src/components/DirectoryMapCanvas.native.tsx', 'src/domain/directoryMapHtml.ts', 'src/vendor/leaflet-1.9.4.json', 'src/vendor/leaflet-LICENSE.txt', 'src/screens/MedicationReminderScreen.tsx', 'modules/klini-jc-vital/ios/KliniJCVitalModule.swift', 'modules/klini-jc-vital/ios/vendor/libBleSDK.a', 'modules/klini-jc-vital/android/libs/v8sdk2.0.jar', 'modules/klini-jc-vital/KliniJCVital.podspec', 'plugins/withJcVital.cjs'];
if (fs.existsSync(path.join(source, 'modules/klini-transtek/index.ts'))) requiredFiles.push('modules/klini-transtek/ios/KliniTranstekModule.swift', 'modules/klini-transtek/ios/KTSTranstekBridge.m', 'modules/klini-transtek/ios/vendor/LSBluetoothPlugin.xcframework/ios-arm64/LSBluetoothPlugin.framework/LSBluetoothPlugin', 'modules/klini-transtek/android/libs/lifesense-device-plugin-v2.4.4-build38.jar', 'modules/klini-transtek/KliniTranstek.podspec', 'plugins/withTranstek.cjs');
for (const required of requiredFiles) {
  if (!manifest.some(file => file.path === required)) throw new Error(`Falta archivo necesario: ${required}`);
}
for (const file of manifest) {
  const target = path.join(destination, file.path);
  if (!target.startsWith(destination + path.sep)) throw new Error('Ruta fuera de la copia.');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(source, file.path), target);
  const copiedHash = crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex');
  if (copiedHash !== file.sha256) throw new Error(`El archivo cambió durante la copia: ${file.path}`);
}
const digest = crypto.createHash('sha256').update(manifest.map(file => `${file.path}\t${file.sha256}`).join('\n')).digest('hex');
const report = { checkedAt: new Date().toISOString(), root: destination, files: manifest.length, bytes: manifest.reduce((sum, file) => sum + file.bytes, 0), digest, safe: true, uploaded: false, profile: 'standalone', iosBuildNumber, manifest };
fs.writeFileSync(path.join(task, 'source-audit.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ...report, manifest: undefined }));
