const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
let harness = fs.readFileSync(path.join(__dirname, 'jcvital-native-check.cjs'), 'utf8')
  .replaceAll('klini-jc-vital', 'klini-transtek').replaceAll('jcvital', 'transtek').replaceAll('JcVital', 'Transtek').replaceAll('JC Vital', 'Transtek');
const fallback = path.join(__dirname, 'transtek-noop-check-plugin.cjs');
fs.writeFileSync(fallback, '/* Isolated compilation only; validates no production permissions. */\nmodule.exports = config => config;\n');
harness = harness.replace("const plugin = path.join(appRoot, 'plugins', 'withTranstek.cjs');", "const productionPlugin = path.join(appRoot, 'plugins', 'withTranstek.cjs');\n  const plugin = fs.existsSync(productionPlugin) ? productionPlugin : path.join(appRoot, 'tmp', 'transtek-noop-check-plugin.cjs');");
fs.writeFileSync(path.join(__dirname, 'transtek-native-check.cjs'), harness);
fs.writeFileSync(path.join(__dirname, 'transtek-prebuild-windows.cjs'), fs.readFileSync(path.join(__dirname, 'jcvital-prebuild-windows.cjs'), 'utf8').replaceAll('jcvital', 'transtek').replaceAll('JC Vital', 'Transtek'));
fs.writeFileSync(path.join(__dirname, 'transtek-compile-android.ps1'), fs.readFileSync(path.join(__dirname, 'jcvital-compile-android.ps1'), 'utf8').replaceAll('klini-jc-vital', 'klini-transtek').replaceAll('jcvital', 'transtek').replaceAll('JC Vital', 'Transtek'));
console.log('Prepared separate Transtek harness helpers.');
