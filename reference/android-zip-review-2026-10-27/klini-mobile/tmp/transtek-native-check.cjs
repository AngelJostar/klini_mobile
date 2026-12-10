/* Local-only CNG harness. No app data, env files, credentials or APK installation. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const appRoot = path.resolve(__dirname, '..');
const checkRoot = path.join(appRoot, '.expo', 'transtek-native-check');
const stage = path.join(checkRoot, 'app');
const moduleName = 'klini-transtek';
const sourceModule = path.join(appRoot, 'modules', moduleName);
const sourceModules = path.join(appRoot, 'node_modules');
const mode = process.argv[2];
const checkInside = (target, root) => {
  const rel = path.relative(root, target);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error(`Unsafe harness path: ${target}`);
};
checkInside(checkRoot, appRoot);
checkInside(stage, checkRoot);
const marker = path.join(checkRoot, 'harness-owner.json');
if (fs.existsSync(checkRoot) && fs.existsSync(marker)) {
  const owner = JSON.parse(fs.readFileSync(marker, 'utf8'));
  if (owner.appRoot !== appRoot || owner.purpose !== 'transtek-local-native-check') throw new Error('Harness ownership mismatch.');
} else if (fs.existsSync(checkRoot) && fs.readdirSync(checkRoot).length) {
  throw new Error('Nonempty unowned harness directory; refusing to overwrite it.');
}
fs.mkdirSync(checkRoot, { recursive: true });
fs.writeFileSync(marker, JSON.stringify({ appRoot, purpose: 'transtek-local-native-check' }, null, 2));
const version = name => JSON.parse(fs.readFileSync(path.join(sourceModules, name, 'package.json'), 'utf8')).version;
const sha256 = filename => crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex');
function collect(folder, root = folder) {
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    if (['node_modules', 'build', '.gradle', '.git'].includes(entry.name)) return [];
    const full = path.join(folder, entry.name);
    return entry.isDirectory() ? collect(full, root) : [{ path: path.relative(root, full).replaceAll('\\', '/'), size: fs.statSync(full).size, sha256: sha256(full) }];
  });
}
function run(label, command, args) {
  const env = { ...process.env, EXPO_NO_DOTENV: '1', EXPO_NO_CLIENT_ENV_VARS: '1', CI: '1' };
  if (label.startsWith('prebuild')) env.EXPO_DEBUG = '1';
  const log = fs.createWriteStream(path.join(checkRoot, `${label}.log`));
  const child = spawn(command, args, { cwd: stage, env, windowsHide: true });
  child.stdout.on('data', data => { log.write(data); process.stdout.write(data); });
  child.stderr.on('data', data => { log.write(data); process.stderr.write(data); });
  child.on('error', error => { log.write(error.message); process.stderr.write(error.message); process.exitCode = 1; });
  child.on('close', (code, signal) => {
    log.end();
    fs.writeFileSync(path.join(checkRoot, `${label}-result.json`), JSON.stringify({ command, args, exitCode: code, signal, checkedAt: new Date().toISOString() }, null, 2));
    process.exitCode = code || (signal ? 1 : 0);
  });
}
if (mode === '--prepare') {
  for (const name of ['package.json', 'expo-module.config.json', 'android/build.gradle']) {
    if (!fs.existsSync(path.join(sourceModule, name))) throw new Error(`Module is not ready: ${name}`);
  }
  const productionPlugin = path.join(appRoot, 'plugins', 'withTranstek.cjs');
  const plugin = fs.existsSync(productionPlugin) ? productionPlugin : path.join(appRoot, 'tmp', 'transtek-noop-check-plugin.cjs');
  if (!fs.existsSync(plugin)) throw new Error('Transtek config plugin is not ready.');
  fs.mkdirSync(stage, { recursive: true });
  const junction = path.join(stage, 'node_modules');
  if (!fs.existsSync(junction)) fs.symlinkSync(sourceModules, junction, 'junction');
  if (fs.realpathSync(junction).toLowerCase() !== fs.realpathSync(sourceModules).toLowerCase()) throw new Error('node_modules junction target mismatch.');
  fs.mkdirSync(path.join(stage, 'modules'), { recursive: true });
  fs.cpSync(sourceModule, path.join(stage, 'modules', moduleName), { recursive: true, filter: source => !path.relative(sourceModule, source).split(path.sep).some(part => ['node_modules', 'build', '.gradle', '.git'].includes(part)) });
  fs.mkdirSync(path.join(stage, 'plugins'), { recursive: true });
  fs.copyFileSync(plugin, path.join(stage, 'plugins', 'withTranstek.cjs'));
  fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify({ name: 'klini-transtek-native-check', version: '1.0.0', private: true, dependencies: Object.fromEntries(['expo', 'react', 'react-native', 'expo-modules-core'].map(name => [name, version(name)])), expo: { autolinking: { nativeModulesDir: './modules' } } }, null, 2));
  fs.writeFileSync(path.join(stage, 'app.json'), JSON.stringify({ expo: { name: 'Klini Transtek native validation', slug: 'klini-transtek-native-check', version: '1.0.0', android: { package: 'mx.klini.transtek.nativecheck' }, plugins: ['./plugins/withTranstek.cjs'] } }, null, 2));
  fs.writeFileSync(path.join(checkRoot, 'source-manifest.json'), JSON.stringify({ scope: 'Isolated Expo58/RN0.88 module compile, not a complete Klini app build.', sourceModule, files: collect(sourceModule), pluginSha256: sha256(plugin), copiedAt: new Date().toISOString() }, null, 2));
  console.log(`Prepared isolated native harness: ${stage}`);
} else if (mode === '--autolink') {
  run('autolink-android', process.execPath, [path.join(sourceModules, 'expo-modules-autolinking', 'bin', 'expo-modules-autolinking.js'), 'resolve', '--platform', 'android', '--project-root', stage, '--json']);
} else if (mode === '--prebuild') {
  run('prebuild-android', process.execPath, ['--require', path.join(appRoot, 'tmp', 'transtek-prebuild-windows.cjs'), path.join(sourceModules, 'expo', 'bin', 'cli'), 'prebuild', '--platform', 'android', '--no-clean', '--no-install', '--skip-dependency-update', 'react-native,react']);
} else {
  throw new Error('Usage: node tmp/transtek-native-check.cjs --prepare|--autolink|--prebuild');
}
