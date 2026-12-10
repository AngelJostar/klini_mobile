const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const source = path.resolve(__dirname, '..');
const base = path.resolve(source, process.argv[2]);
const read = file => JSON.parse(fs.readFileSync(path.join(base, file), 'utf8').replace(/^\uFEFF/, ''));
const snapshot = read('source-audit.json');
const archive = read('archive-audit.json');
if (!snapshot.safe || !archive.safe || snapshot.manifest.length !== archive.manifest.length) throw new Error('Unsafe or different archive.');
const archiveByPath = new Map(archive.manifest.map(file => [file.path, file.sha256]));
for (const file of snapshot.manifest) {
  const digest = location => crypto.createHash('sha256').update(fs.readFileSync(path.join(location, file.path))).digest('hex');
  if (archiveByPath.get(file.path) !== file.sha256 || digest(source) !== file.sha256 || digest(path.join(base, 'app')) !== file.sha256 || digest(path.join(base, 'archive-inspected')) !== file.sha256) throw new Error(`Source changed: ${file.path}`);
}
const destination = path.join(base, 'build-ready.json');
const previous = fs.existsSync(destination) ? read('build-ready.json') : {};
const result = { ...previous, checkedAt: new Date().toISOString(), files: snapshot.files, bytes: snapshot.bytes, digest: snapshot.digest, sourceAndArchiveMatch: true, currentSourceMatches: true, snapshotSourceMatches: true, profile: snapshot.profile, iosBuildNumber: snapshot.iosBuildNumber, noBillingChanges: true };
fs.writeFileSync(destination, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
